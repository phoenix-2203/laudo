// Laudo on Stellar testnet against Trustless Work's v1 single-release escrow,
// the build the Trustless Work API and Escrow Blocks deploy today.
//
//   LAUDO_ID=C... node scripts/testnet/laudo-v1.mjs
//
// Runs two cases on fresh v1 escrows (testnet XLM): sealed offers that settle,
// and a panel that decides. Prints every transaction link and writes a record.
import { execFileSync } from 'node:child_process'
import { writeFileSync, mkdirSync } from 'node:fs'
import { createHash, randomBytes } from 'node:crypto'
import { Address, Keypair, contract, rpc } from '@stellar/stellar-sdk'

const NET = 'testnet'
const RPC = 'https://soroban-testnet.stellar.org'
const PASS = 'Test SDF Network ; September 2015'
const X = 'https://stellar.expert/explorer/testnet'
// Wasm of Trustless Work's v1 single-release escrow, already installed on testnet by the API.
const V1_WASM = '7c3f7b2af92ad86092708b23babf80f9e1308d7f3ce18b703b9499192ecc934b'
const WINDOW = 60
const ROOT = new URL('../../', import.meta.url).pathname
const AMOUNT = 100_000_000n // 10 XLM

const LAUDO = process.env.LAUDO_ID
if (!LAUDO) throw new Error('Set LAUDO_ID to a Laudo built from the laudo-v1 branch')

const server = new rpc.Server(RPC)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (...a) => console.error(...a)
const tx = (h) => `${X}/tx/${h}`
const record = { network: NET, laudo: LAUDO, escrowBuild: `Trustless Work single-release v1 (wasm ${V1_WASM})`, startedAt: new Date().toISOString(), runs: {} }

const cli = (...args) => execFileSync('stellar', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const ids = {}
function key(name) {
  if (!ids[name]) {
    try { cli('keys', 'public-key', name) } catch { cli('keys', 'generate', name, '--network', NET, '--fund') }
    ids[name] = Keypair.fromSecret(cli('keys', 'secret', name))
  }
  return ids[name]
}
const pub = (n) => key(n).publicKey()
async function client(contractId, signer) {
  const kp = key(signer)
  return contract.Client.from({ contractId, rpcUrl: RPC, networkPassphrase: PASS, publicKey: kp.publicKey(), ...contract.basicNodeSigner(kp, PASS) })
}
const unwrap = (r) => (r && typeof r.unwrap === 'function' ? r.unwrap() : r)
async function send(t, others = []) {
  for (const o of others) {
    const kp = key(o)
    await t.signAuthEntries({ address: kp.publicKey(), ...contract.basicNodeSigner(kp, PASS) })
  }
  const sent = await t.signAndSend()
  return sent.sendTransactionResponse?.hash ?? sent.getTransactionResponse?.txHash
}
function addrKey(a) {
  const sc = Address.fromString(a).toScAddress()
  const kind = sc.switch().value
  return `${kind}:${Buffer.from(kind === 0 ? sc.accountId().ed25519() : sc.contractId()).toString('hex')}`
}
const sorted = (entries) => new Map([...entries].sort(([a], [b]) => (addrKey(a) < addrKey(b) ? -1 : 1)))
const sha = (s) => createHash('sha256').update(s).digest()
const seal = (round, bps, salt) => {
  const b = Buffer.alloc(8)
  b.writeUInt32BE(round, 0)
  b.writeUInt32BE(bps, 4)
  return createHash('sha256').update(Buffer.concat([b, salt])).digest()
}

for (const n of ['deployer', 'platform', 'client', 'freelancer', 'panel1', 'panel2', 'panel3', 'bystander']) key(n)
const xlmSac = cli('contract', 'id', 'asset', '--asset', 'native', '--network', NET)
const balance = async (who) => unwrap((await (await client(xlmSac, 'bystander')).balance({ id: who })).result)
const fmt = (s) => (Number(s) / 1e7).toFixed(4)
log(`Laudo ${LAUDO}`)

/** A v1 escrow with Laudo as its resolver; terms signed by the platform (v1's admin), client and freelancer; funded and disputed. */
async function prepare(name, { evidence = WINDOW, voting = WINDOW } = {}) {
  const esc = cli('contract', 'deploy', '--wasm-hash', V1_WASM, '--source', 'deployer', '--network', NET)
  const run = { escrow: esc, txs: {} }
  record.runs[name] = run
  log(`\n== ${name}: v1 escrow ${esc}`)
  const asPlatform = await client(esc, 'platform')
  run.txs.init = await send(await asPlatform.initialize_escrow({
    escrow_properties: {
      engagement_id: `bb-${Date.now()}`, title: 'Bug bounty: checkout API', description: 'Report a critical bug',
      roles: {
        approver: pub('client'), service_provider: pub('freelancer'), platform: pub('platform'),
        release_signer: pub('client'), dispute_resolver: LAUDO, receiver: pub('freelancer'),
      },
      amount: AMOUNT, platform_fee: 0,
      milestones: [{ description: 'Valid bug report', status: 'Pending', evidence: '', approved: false }],
      flags: { disputed: false, released: false, resolved: false },
      trustline: { address: xlmSac }, receiver_memo: 0,
    },
  }))
  const laudo = await client(LAUDO, 'platform')
  run.txs.register = await send(await laudo.register({
    escrow: esc,
    terms: {
      kind: { tag: 'SingleV1', values: undefined },
      panel: [pub('panel1'), pub('panel2'), pub('panel3')], quorum: 2,
      evidence_secs: BigInt(evidence), vote_secs: BigInt(voting),
      default_split: sorted([[pub('client'), 10_000], [pub('freelancer'), 0]]),
    },
  }), ['client', 'freelancer'])
  log(`   terms signed by the platform, client and researcher: ${tx(run.txs.register)}`)
  const asClient = await client(esc, 'client')
  const current = unwrap((await asClient.get_escrow()).result)
  run.txs.fund = await send(await asClient.fund_escrow({ signer: pub('client'), expected_escrow: current, amount: AMOUNT }))
  run.txs.dispute = await send(await asClient.dispute_escrow({ signer: pub('client') }))
  run.txs.open = await send(await (await client(LAUDO, 'bystander')).open_case({ escrow: esc, milestone: 0 }))
  run.openedAt = Date.now()
  run.windows = { evidence, voting }
  log(`   funded 10 XLM, disputed, case opened by a bystander: ${tx(run.txs.open)}`)
  return run
}

// 1. Sealed offers that overlap settle at the midpoint, no panel.
const o = await prepare('offers')
{
  const salt = { client: randomBytes(32), freelancer: randomBytes(32) }
  const c = await client(LAUDO, 'client'), f = await client(LAUDO, 'freelancer')
  o.txs.sealClient = await send(await c.seal_offer({ escrow: o.escrow, milestone: 0, party: pub('client'), seal: seal(0, 7000, salt.client) }))
  o.txs.sealProvider = await send(await f.seal_offer({ escrow: o.escrow, milestone: 0, party: pub('freelancer'), seal: seal(0, 6000, salt.freelancer) }))
  const f0 = await balance(pub('freelancer'))
  o.txs.revealClient = await send(await c.reveal_offer({ escrow: o.escrow, milestone: 0, party: pub('client'), bps: 7000, salt: salt.client }))
  o.txs.revealProvider = await send(await f.reveal_offer({ escrow: o.escrow, milestone: 0, party: pub('freelancer'), bps: 6000, salt: salt.freelancer }))
  o.outcome = unwrap((await f.get_case({ escrow: o.escrow, milestone: 0 })).result).outcome.tag
  o.researcherGot = fmt((await balance(pub('freelancer'))) - f0)
  log(`   offers 70% / 60% -> ${o.outcome} at 65%: researcher +${o.researcherGot} XLM (net of fees and tx costs) ${tx(o.txs.revealProvider)}`)
}

// 2. Evidence, then a 2-of-3 panel verdict executed by a bystander.
const p = await prepare('panel', { evidence: 90, voting: 900 })
{
  p.txs.evidenceClient = await send(await (await client(LAUDO, 'client')).file_evidence({ escrow: p.escrow, milestone: 0, party: pub('client'), uri: 'ipfs://not-reproducible', sha256: sha('not-reproducible') }))
  p.txs.evidenceProvider = await send(await (await client(LAUDO, 'freelancer')).file_evidence({ escrow: p.escrow, milestone: 0, party: pub('freelancer'), uri: 'ipfs://poc-video', sha256: sha('poc-video') }))
  const ms = p.openedAt + (p.windows.evidence + 8) * 1000 - Date.now()
  if (ms > 0) { log(`   waiting ${Math.ceil(ms / 1000)} s for the evidence window to close…`); await wait(ms) }
  const verdict = sorted([[pub('freelancer'), 8000], [pub('client'), 2000]])
  for (const m of ['panel1', 'panel3']) {
    p.txs[`vote_${m}`] = await send(await (await client(LAUDO, m)).vote({ escrow: p.escrow, milestone: 0, member: pub(m), split: verdict, reason_uri: `ipfs://reason-${m}` }))
  }
  const by = await client(LAUDO, 'bystander')
  const f0 = await balance(pub('freelancer')), c0 = await balance(pub('client'))
  p.txs.execute = await send(await by.execute({ escrow: p.escrow, milestone: 0 }))
  p.outcome = unwrap((await by.get_case({ escrow: p.escrow, milestone: 0 })).result).outcome.tag
  p.researcherGot = fmt((await balance(pub('freelancer'))) - f0)
  p.clientGot = fmt((await balance(pub('client'))) - c0)
  log(`   2 of 3 panel members voted 80/20; a bystander executed -> ${p.outcome}: researcher +${p.researcherGot} XLM, client +${p.clientGot} XLM ${tx(p.txs.execute)}`)
}

record.finishedAt = new Date().toISOString()
mkdirSync(`${ROOT}docs/runs`, { recursive: true })
const out = `${ROOT}docs/runs/laudo-v1-testnet-${record.startedAt.slice(0, 10)}.json`
writeFileSync(out, JSON.stringify(record, (k, v) => (typeof v === 'bigint' ? v.toString() : v), 2))
log(`\nRecord written to ${out.replace(ROOT, '')}`)
