import { Buffer } from 'buffer'
import {
  type Transaction,
  Address, Asset, Keypair, Operation, TransactionBuilder, contract, nativeToScVal, rpc, scValToNative,
} from '@stellar/stellar-sdk'
import { TW_API_TESTNET_WASM, config } from '../config'
import { getLaudoState, offerSeal, server, specClient } from './chain'
import { sortedByAddress } from './maps'
import { fundedKeypair, sendAndWait, signAsKeypair, submitCall } from './submit'
import { laudoClient } from './useWallet'

type Tx = contract.AssembledTransaction<unknown>
export type Authorize = (tx: Tx) => Promise<void>

export const DEMO_AMOUNT = 100n * 10_000_000n // 100 XLM
export const WINDOW_SECS = 60
const XLM = Asset.native().contractId(config.passphrase)

export interface Demo {
  escrow: string
  judge: string
  runner: Keypair
  client: Keypair
  platform: string
  panel: Keypair[]
  txs: Record<string, string>
  clientOffer: number
  judgeSalt?: Uint8Array
  judgeBps?: number
  round: number
}

export type Step = 'accounts' | 'deploy' | 'init' | 'terms' | 'fund' | 'dispute' | 'open'

/**
 * Build a real Trustless Work escrow (the build the TW API deploys) with Laudo
 * as its only resolver. Bots play the admin, the client and the panel; the
 * visitor is the freelancer and signs the terms from their own wallet.
 */
export async function setUp(judge: string, authorize: Authorize, onStep: (s: Step) => void): Promise<Demo> {
  onStep('accounts')
  const [runner, client] = await Promise.all([fundedKeypair(), fundedKeypair()])
  const panel = [Keypair.random(), Keypair.random(), Keypair.random()]
  const platform = Keypair.random().publicKey()
  const d: Demo = {
    escrow: '', judge, runner, client, platform, panel, txs: {}, round: 0,
    // The client's private limit: the most it will give the freelancer.
    clientOffer: 5500 + Math.floor(Math.random() * 26) * 100,
  }
  // Panel members sign votes with their accounts, so the accounts must exist.
  let made = new TransactionBuilder(await server().getAccount(runner.publicKey()), { fee: '1000', networkPassphrase: config.passphrase })
  for (const p of panel) made = made.addOperation(Operation.createAccount({ destination: p.publicKey(), startingBalance: '2' }))
  const accounts = made.setTimeout(90).build()
  accounts.sign(runner)
  d.txs.accounts = await sendAndWait(accounts)

  onStep('deploy')
  const salt = crypto.getRandomValues(new Uint8Array(32))
  const deploy = new TransactionBuilder(await server().getAccount(runner.publicKey()), { fee: '2000000', networkPassphrase: config.passphrase })
    .addOperation(
      Operation.createCustomContract({
        address: Address.fromString(runner.publicKey()),
        wasmHash: Buffer.from(TW_API_TESTNET_WASM, 'hex'),
        salt: Buffer.from(salt),
        constructorArgs: [
          nativeToScVal(Address.fromString(runner.publicKey()), { type: 'address' }),
          nativeToScVal(Buffer.alloc(32), { type: 'bytes' }),
        ],
      }),
    )
    .setTimeout(90)
    .build()
  const sim = await server().simulateTransaction(deploy)
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error)
  d.escrow = String(scValToNative(sim.result!.retval))
  const ready = rpc.assembleTransaction(deploy, sim).build()
  ready.sign(runner)
  d.txs.deploy = await sendAndWait(ready)

  onStep('init')
  const asAdmin = await specClient('testnet', d.escrow, runner.publicKey())
  const init = await (asAdmin as any).initialize_escrow({
    escrow_properties: {
      engagement_id: `laudo-try-${Date.now()}`,
      title: 'Website redesign',
      description: 'New homepage, mobile first',
      roles: {
        approvers: [client.publicKey()],
        service_providers: [judge],
        platform,
        release_signers: [client.publicKey()],
        dispute_resolvers: [config.laudoId],
        receiver: judge,
        admin: runner.publicKey(),
        observers: [],
      },
      amount: DEMO_AMOUNT,
      platform_fee: 0,
      milestones: [{ description: 'Ship the new homepage', status: 'Pending', evidence: '', approvals: { target: 1, approval_count: 0, approved_by: [] } }],
      dispute: { is_disputed: false, reason: '', resolved: false },
      released: false,
      trustline: { address: XLM },
      receiver_memo: 0,
    },
  })
  d.txs.init = await submit(init, d)

  onStep('terms')
  const reg = await laudoClient(runner.publicKey()).register({
    escrow: d.escrow,
    terms: {
      kind: { tag: 'SingleDevelop', values: undefined },
      panel: panel.map((p) => p.publicKey()),
      quorum: 2,
      evidence_secs: BigInt(WINDOW_SECS),
      vote_secs: BigInt(WINDOW_SECS),
      default_split: sortedByAddress(new Map([[client.publicKey(), 5000], [judge, 5000]])),
    },
  })
  d.txs.terms = await submit(reg as Tx, d, [client], authorize)

  onStep('fund')
  const asClient = await specClient('testnet', d.escrow, runner.publicKey())
  const current = unwrap((await (asClient as any).get_escrow()).result)
  d.txs.fund = await submit(await (asClient as any).fund_escrow({ signer: client.publicKey(), expected_escrow: current, amount: DEMO_AMOUNT }), d, [client])

  onStep('dispute')
  d.txs.dispute = await submit(
    await (asClient as any).dispute_escrow({ signer: client.publicKey(), reason: 'The homepage shipped late and breaks on mobile' }),
    d,
    [client],
  )

  onStep('open')
  d.txs.open = await submit((await laudoClient(runner.publicKey()).open_case({ escrow: d.escrow, milestone: 0 })) as Tx, d)
  return d
}

/** Sign with bots (and optionally the visitor), then submit from the runner. */
async function submit(t: Tx, d: Demo, bots: Keypair[] = [], authorize?: Authorize): Promise<string> {
  for (const b of bots) await signAsKeypair(t, b)
  if (authorize) await authorize(t)
  return submitCall(t.built as Transaction, d.runner)
}

const unwrap = (r: any) => (r && typeof r.unwrap === 'function' ? r.unwrap() : r)

// ------------------------------------------------------------------ endings

/** Both sides seal: the bot client its private limit, the visitor what they will accept. */
export async function sealOffers(d: Demo, judgeBps: number, authorize: Authorize) {
  const salt = crypto.getRandomValues(new Uint8Array(32))
  d.judgeSalt = salt
  d.judgeBps = judgeBps
  const L = laudoClient(d.runner.publicKey())
  const cSalt = clientSalt(d)
  d.txs[`sealClient${d.round}`] = await submit(
    (await L.seal_offer({ escrow: d.escrow, milestone: 0, party: d.client.publicKey(), seal: Buffer.from(await offerSeal(d.round, d.clientOffer, cSalt)) })) as Tx,
    d,
    [d.client],
  )
  d.txs[`sealYou${d.round}`] = await submit(
    (await L.seal_offer({ escrow: d.escrow, milestone: 0, party: d.judge, seal: Buffer.from(await offerSeal(d.round, judgeBps, salt)) })) as Tx,
    d,
    [],
    authorize,
  )
}

/** Both reveal. Returns true if the case settled. */
export async function revealOffers(d: Demo, authorize: Authorize): Promise<boolean> {
  const L = laudoClient(d.runner.publicKey())
  d.txs[`revealClient${d.round}`] = await submit(
    (await L.reveal_offer({ escrow: d.escrow, milestone: 0, party: d.client.publicKey(), bps: d.clientOffer, salt: Buffer.from(clientSalt(d)) })) as Tx,
    d,
    [d.client],
  )
  const last = (await L.reveal_offer({ escrow: d.escrow, milestone: 0, party: d.judge, bps: d.judgeBps!, salt: Buffer.from(d.judgeSalt!) })) as Tx
  d.txs[`revealYou${d.round}`] = await submit(last, d, [], authorize)
  const settled = d.clientOffer >= d.judgeBps!
  if (!settled) d.round += 1
  return settled
}

/** The bot client's salt is derived from its key, so it never needs storing. */
function clientSalt(d: Demo): Uint8Array {
  const raw = d.client.rawSecretKey()
  const out = new Uint8Array(32)
  for (let i = 0; i < 32; i++) out[i] = raw[i] ^ (d.round * 31 + 7)
  return out
}

/** The visitor files evidence (a link and its file's SHA-256). */
export async function fileEvidence(d: Demo, uri: string, sha256: Uint8Array, authorize: Authorize) {
  const L = laudoClient(d.runner.publicKey())
  d.txs.evidenceYou = await submit(
    (await L.file_evidence({ escrow: d.escrow, milestone: 0, party: d.judge, uri, sha256: Buffer.from(sha256) })) as Tx,
    d,
    [],
    authorize,
  )
}

/** The bot client files its evidence. */
export async function clientEvidence(d: Demo) {
  const L = laudoClient(d.runner.publicKey())
  const text = new TextEncoder().encode('Screenshots: the homepage breaks below 400 px wide, delivered 9 days late.')
  const sha = new Uint8Array(await crypto.subtle.digest('SHA-256', text))
  d.txs.evidenceClient = await submit(
    (await L.file_evidence({ escrow: d.escrow, milestone: 0, party: d.client.publicKey(), uri: 'ipfs://laudo-demo/client-screenshots', sha256: Buffer.from(sha) })) as Tx,
    d,
    [d.client],
  )
}

/** Two of the three bot panel members vote the same split. */
export async function panelVotes(d: Demo, providerBps = 7000) {
  const L = laudoClient(d.runner.publicKey())
  const split = sortedByAddress(new Map([[d.judge, providerBps], [d.client.publicKey(), 10_000 - providerBps]]))
  // Safe to call again after a reload: members who already voted are skipped.
  const voted = new Set((await getLaudoState('testnet', d.escrow)).votes.map((v) => v.member))
  for (const i of [0, 2]) {
    if (voted.has(d.panel[i].publicKey())) continue
    d.txs[`vote${i + 1}`] = await submit(
      (await L.vote({ escrow: d.escrow, milestone: 0, member: d.panel[i].publicKey(), split, reason_uri: `ipfs://laudo-demo/reason-${i + 1}` })) as Tx,
      d,
      [d.panel[i]],
    )
  }
}

/** Anyone settles: the runner pays the fee, nobody's key decides. */
export async function execute(d: Demo) {
  // Someone may have closed it already (the keeper, or this page before a reload).
  const s = await getLaudoState('testnet', d.escrow)
  if (s.case && s.case.outcome !== 'Open') return
  d.txs.execute = await submit((await laudoClient(d.runner.publicKey()).execute({ escrow: d.escrow, milestone: 0 })) as Tx, d)
}
