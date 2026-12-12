// Laudo 2 on Stellar testnet, against all four Trustless Work escrow builds.
//
//   node scripts/testnet/laudo2.mjs            (deploys a fresh Laudo)
//   LAUDO_ID=C... node scripts/testnet/laudo2.mjs
//
// Needs the stellar CLI on PATH with testnet identities (created if missing):
// deployer admin platform client freelancer panel1 panel2 panel3 bystander.
// Uses testnet XLM. Prints every transaction link and writes a JSON record.
import { execFileSync } from 'node:child_process'
import { writeFileSync, mkdirSync } from 'node:fs'
import { createHash, randomBytes } from 'node:crypto'
import { Address, Keypair, Operation, TransactionBuilder, contract, rpc } from '@stellar/stellar-sdk'

const NET = 'testnet'
const RPC = 'https://soroban-testnet.stellar.org'
const PASS = 'Test SDF Network ; September 2015'
const X = 'https://stellar.expert/explorer/testnet'
const TW_TESTNET_FEE = 'GA6KH5VWPCHBOEF63X57SPX6T4H366YFFKKGCVDBTXT2N7JVL6PJCK7G'
const TW_MAIN_FEE = 'GBWWSOATPLIC72ZBOIM7WJCT7VCAHNWW4QUBZ2H4FORMCCIUM5ZVKSZN'
const WINDOW = 60
const ROOT = new URL('../../', import.meta.url).pathname
const WASM = {
  laudo: `${ROOT}target/wasm32v1-none/release/laudo.wasm`,
  SingleMain: `${ROOT}vendor/trustless-work/escrow_single_release_v2.wasm`,
  SingleDevelop: '20acea4875ad1fa39b538e922f2561b5df7685cafe871958e87693e6d259b9c3', // installed by the TW API
  MultiMain: `${ROOT}vendor/trustless-work/escrow_multi_release_v2.wasm`,
  MultiDevelop: `${ROOT}vendor/trustless-work/escrow_multi_release_v2_develop.wasm`,
}
const XLM = 10_000_000n
const AMOUNT = 10n * XLM

const server = new rpc.Server(RPC)
const wait = async (ms) => new Promise((r) => setTimeout(r, ms))
const log = (...a) => console.error(...a)
const record = { network: NET, startedAt: new Date().toISOString(), runs: {} }
const tx = (h) => `${X}/tx/${h}`

function cli(...args) {
  return execFileSync('stellar', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}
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
  return contract.Client.from({
    contractId, rpcUrl: RPC, networkPassphrase: PASS, publicKey: kp.publicKey(),
    ...contract.basicNodeSigner(kp, PASS),
  })
}
const getIn = (m, k) => (m instanceof Map ? m.get(k) : Array.isArray(m) ? (m.find(([a]) => a === k) ?? [])[1] : m?.[k])
const unwrap = (r) => (r && typeof r.unwrap === 'function' ? r.unwrap() : r)

/** Sign (auth entries of `others`, then the envelope by the source) and send. */
async function send(t, others = []) {
  for (const o of others) {
    const kp = key(o)
    await t.signAuthEntries({ address: kp.publicKey(), ...contract.basicNodeSigner(kp, PASS) })
  }
  const sent = await t.signAndSend()
  return sent.sendTransactionResponse?.hash ?? sent.getTransactionResponse?.txHash
}

const LAUDO_ERRORS = { 1: 'TermsAlreadyRegistered', 2: 'TermsNotFound', 3: 'NotSoleResolver', 4: 'EscrowAlreadyFunded', 5: 'InvalidPanel', 6: 'InvalidQuorum', 7: 'InvalidWindow', 8: 'InvalidSplit', 9: 'PanelMemberIsParty', 10: 'EscrowNotDisputed', 11: 'CaseAlreadyOpen', 12: 'CaseNotFound', 13: 'NotParty', 14: 'NotPanelMember', 15: 'EvidenceWindowClosed', 16: 'TooMuchEvidence', 17: 'VotingNotOpen', 18: 'VotingClosed', 19: 'AlreadyVoted', 20: 'QuorumNotReached', 21: 'AlreadyExecuted', 22: 'NothingToDistribute', 23: 'TextTooLong', 24: 'TooManyParties', 25: 'NotClientOrProvider', 26: 'OfferAlreadySealed', 27: 'OffersNotSealed', 28: 'OfferDoesNotMatchSeal', 29: 'InvalidMilestone', 30: 'NothingHeld', 31: 'CannotReceiveYet', 32: 'OfferAlreadyRevealed' }
/** Expect a call to fail at simulation; return Laudo's error name (or the host error) it gave. */
async function refused(build) {
  let text = ''
  try {
    const t = await build()
    if (!(t.result && typeof t.result.isErr === 'function' && t.result.isErr())) return 'NOT REFUSED'
    text = String(t.simulation?.error ?? '')
  } catch (e) {
    text = String(e?.message ?? e)
  }
  const m = text.match(/Error\(Contract, #(\d+)\)/)
  if (m) return LAUDO_ERRORS[m[1]] ? `${LAUDO_ERRORS[m[1]]} (#${m[1]})` : `contract error #${m[1]}`
  const h = text.match(/Error\((\w+), (\w+)\)/)
  return h ? `${h[1]}/${h[2]}` : text.slice(0, 60) || 'refused'
}

function deploy(wasmOrHash, ...ctor) {
  const src = wasmOrHash.endsWith('.wasm') ? ['--wasm', wasmOrHash] : ['--wasm-hash', wasmOrHash]
  return cli('contract', 'deploy', ...src, '--source', 'deployer', '--network', NET, '--', ...ctor)
}

async function friendbot(addr) {
  try { await server.getAccount(addr) } catch { await fetch(`https://friendbot.stellar.org/?addr=${addr}`) }
}


/** Soroban rejects maps whose keys are out of order: accounts before contracts, then raw bytes. */
function addrKey(a) {
  const sc = Address.fromString(a).toScAddress()
  const kind = sc.switch().value
  const bytes = kind === 0 ? sc.accountId().ed25519() : sc.contractId()
  return `${kind}:${Buffer.from(bytes).toString('hex')}`
}
const sorted = (entries) => new Map([...entries].sort(([a], [b]) => (addrKey(a) < addrKey(b) ? -1 : 1)))

const sha = (s) => createHash('sha256').update(s).digest()
const seal = (round, bps, salt) => {
  const b = Buffer.alloc(8)
  b.writeUInt32BE(round, 0)
  b.writeUInt32BE(bps, 4)
  return createHash('sha256').update(Buffer.concat([b, salt])).digest()
}

// ---------------------------------------------------------------- setup

for (const n of ['deployer', 'admin', 'platform', 'client', 'freelancer', 'panel1', 'panel2', 'panel3', 'bystander']) key(n)
await friendbot(TW_MAIN_FEE) // main builds pay TW's mainnet fee account, which testnet lacks
const xlmSac = cli('contract', 'id', 'asset', '--asset', 'native', '--network', NET)
try { cli('contract', 'asset', 'deploy', '--asset', 'native', '--source', 'deployer', '--network', NET) } catch {}

const LAUDO = process.env.LAUDO_ID || deploy(WASM.laudo, '--tw_fee', TW_TESTNET_FEE)
record.laudo = LAUDO
log(`Laudo ${LAUDO}  (Trustless Work testnet fee account pinned: ${TW_TESTNET_FEE})`)

const single = (resolver, receiver) => ({
  engagement_id: `laudo-${Date.now()}`, title: 'Logo design', description: 'Three logo concepts',
  roles: {
    approvers: [pub('client')], service_providers: [pub('freelancer')], platform: pub('platform'),
    release_signers: [pub('client')], dispute_resolvers: [resolver], receiver, admin: pub('admin'), observers: [],
  },
  amount: AMOUNT, platform_fee: 0,
  milestones: [{ description: 'Deliver 3 concepts', status: 'Pending', evidence: '', approvals: { target: 1, approval_count: 0, approved_by: [] } }],
  dispute: { is_disputed: false, reason: '', resolved: false }, released: false,
  trustline: { address: xlmSac }, receiver_memo: 0,
})
const multi = (resolver, receiver) => ({
  engagement_id: `laudo-${Date.now()}`, title: 'Website', description: 'Design, then build',
  roles: {
    approvers: [pub('client')], service_providers: [pub('freelancer')], platform: pub('platform'),
    release_signers: [pub('client')], dispute_resolvers: [resolver], admin: pub('admin'), observers: [],
  },
  platform_fee: 0,
  milestones: ['Design', 'Build'].map((d) => ({
    description: d, status: 'Pending', evidence: '', approvals: { target: 1, approval_count: 0, approved_by: [] },
    amount: AMOUNT / 2n, dispute: { is_disputed: false, reason: '', resolved: false }, released: false, receiver,
  })),
  trustline: { address: xlmSac }, receiver_memo: 0,
})

/** Create a Trustless Work escrow of `kind` with Laudo as sole resolver, register terms, fund and dispute it. */
async function prepare(kind, { receiver = pub('freelancer'), defaultSplit, signers = ['client', 'freelancer'], evidence = WINDOW, voting = WINDOW } = {}) {
  const isMulti = kind.startsWith('Multi')
  const zero = '0'.repeat(64)
  const esc = deploy(WASM[kind], '--admin', pub('admin'), '--approved_wasm_hash', zero)
  const run = { kind, escrow: esc, txs: {} }
  record.runs[kind] = run
  log(`\n== ${kind}: escrow ${esc}`)

  const asAdmin = await client(esc, 'admin')
  run.txs.init = await send(await asAdmin.initialize_escrow({ escrow_properties: (isMulti ? multi : single)(LAUDO, receiver) }))

  const laudo = await client(LAUDO, 'admin')
  const terms = {
    kind: { tag: kind, values: undefined },
    panel: [pub('panel1'), pub('panel2'), pub('panel3')], quorum: 2,
    evidence_secs: BigInt(evidence), vote_secs: BigInt(voting),
    default_split: defaultSplit ?? sorted([[pub('client'), 10_000], [pub('freelancer'), 0]]),
  }
  // Admin, client and freelancer all sign the terms.
  run.txs.register = await send(await laudo.register({ escrow: esc, terms }), signers)
  log(`   terms signed by the admin and ${signers.join(', ')}: ${tx(run.txs.register)}`)

  const asClient = await client(esc, 'client')
  const current = unwrap((await asClient.get_escrow()).result)
  run.txs.fund = await send(await asClient.fund_escrow({ signer: pub('client'), expected_escrow: current, amount: AMOUNT }))
  run.txs.dispute = isMulti
    ? await send(await asClient.dispute_milestones({ signer: pub('client'), milestone_indices: [0], reason: 'Milestone not delivered' }))
    : await send(await asClient.dispute_escrow({ signer: pub('client'), reason: 'Work not delivered' }))
  const byBystander = await client(LAUDO, 'bystander')
  run.txs.open = await send(await byBystander.open_case({ escrow: esc, milestone: 0 }))
  run.openedAt = Date.now()
  run.windows = { evidence, voting }
  log(`   funded 10 XLM, disputed, case opened by a bystander: ${tx(run.txs.open)}`)
  return run
}

const balance = async (who) => {
  const c = await client(xlmSac, 'bystander')
  try { return unwrap((await c.balance({ id: who })).result) } catch { return null }
}
const fmt = (stroops) => (stroops == null ? 'n/a' : (Number(stroops) / 1e7).toFixed(4))

// ---------------------------------------------------------------- runs

// 1. TW API build (develop): settle first with sealed offers.
const d = await prepare('SingleDevelop')
{
  const salt = { client: randomBytes(32), freelancer: randomBytes(32) }
  const give = 7000, take = 6000 // client gives up to 70%, provider takes 60%
  const c = await client(LAUDO, 'client'), f = await client(LAUDO, 'freelancer')
  d.txs.sealClient = await send(await c.seal_offer({ escrow: d.escrow, milestone: 0, party: pub('client'), seal: seal(0, give, salt.client) }))
  d.txs.sealProvider = await send(await f.seal_offer({ escrow: d.escrow, milestone: 0, party: pub('freelancer'), seal: seal(0, take, salt.freelancer) }))
  d.attacks = {
    revealDifferentNumber: await refused(() => c.reveal_offer({ escrow: d.escrow, milestone: 0, party: pub('client'), bps: 5000, salt: salt.client })),
    outsiderSeals: await refused(async () => (await client(LAUDO, 'panel1')).seal_offer({ escrow: d.escrow, milestone: 0, party: pub('panel1'), seal: randomBytes(32) })),
  }
  const f0 = await balance(pub('freelancer')), c0 = await balance(pub('client'))
  d.txs.revealClient = await send(await c.reveal_offer({ escrow: d.escrow, milestone: 0, party: pub('client'), bps: give, salt: salt.client }))
  d.txs.revealProvider = await send(await f.reveal_offer({ escrow: d.escrow, milestone: 0, party: pub('freelancer'), bps: take, salt: salt.freelancer }))
  const cs = unwrap((await f.get_case({ escrow: d.escrow, milestone: 0 })).result)
  d.outcome = cs.outcome.tag
  d.freelancerGot = fmt((await balance(pub('freelancer'))) - f0)
  d.clientGot = fmt((await balance(pub('client'))) - c0)
  log(`   sealed offers 70% / 60% -> ${d.outcome} at 65%: freelancer +${d.freelancerGot} XLM, client +${d.clientGot} XLM (net of fees and tx costs) ${tx(d.txs.revealProvider)}`)
  log(`   refused: reveal a different number -> ${d.attacks.revealDifferentNumber}; outsider seals -> ${d.attacks.outsiderSeals}`)
}

// 2. Single main: panel decision, settled by a bystander.
const s = await prepare('SingleMain', { evidence: 90, voting: 900 })
// Evidence during the window.
{
  const c = await client(LAUDO, 'client'), f = await client(LAUDO, 'freelancer')
  s.txs.evidenceClient = await send(await c.file_evidence({ escrow: s.escrow, milestone: 0, party: pub('client'), uri: 'ipfs://client-brief', sha256: sha('client-brief') }))
  s.txs.evidenceProvider = await send(await f.file_evidence({ escrow: s.escrow, milestone: 0, party: pub('freelancer'), uri: 'ipfs://delivery-log', sha256: sha('delivery-log') }))
  s.attacks = {
    voteDuringEvidence: await refused(async () => (await client(LAUDO, 'panel1')).vote({ escrow: s.escrow, milestone: 0, member: pub('panel1'), split: sorted([[pub('freelancer'), 10000]]), reason_uri: '' })),
    outsiderEvidence: await refused(async () => (await client(LAUDO, 'bystander')).file_evidence({ escrow: s.escrow, milestone: 0, party: pub('bystander'), uri: 'x', sha256: sha('x') })),
    longUri: await refused(() => c.file_evidence({ escrow: s.escrow, milestone: 0, party: pub('client'), uri: 'x'.repeat(201), sha256: sha('y') })),
  }
  log(`\n   evidence filed by both sides on SingleMain; refused: vote during evidence -> ${s.attacks.voteDuringEvidence}; outsider evidence -> ${s.attacks.outsiderEvidence}; 201-byte URI -> ${s.attacks.longUri}`)
}

// 3. Multi main: silent panel, default for milestone 0 only.
const m = await prepare('MultiMain')
// 4. Multi develop: the receiver signs the terms, then deletes its account so it
//    cannot receive XLM at payout time. Its share is held instead of blocking the award.
const ghost = Keypair.random()
ids.ghost = ghost
await friendbot(ghost.publicKey())
const g = await prepare('MultiDevelop', {
  signers: ['client', 'freelancer', 'ghost'],
  receiver: ghost.publicKey(),
  defaultSplit: sorted([[pub('client'), 4000], [ghost.publicKey(), 6000]]),
})
g.ghost = ghost.publicKey()

const until = async (t) => { const ms = t - Date.now(); if (ms > 0) { log(`   waiting ${Math.ceil(ms / 1000)} s for the window to close…`); await wait(ms) } }

await until(s.openedAt + (s.windows.evidence + 8) * 1000)
{
  const verdict = sorted([[pub('freelancer'), 7000], [pub('client'), 3000]])
  for (const p of ['panel1', 'panel3']) {
    s.txs[`vote_${p}`] = await send(await (await client(LAUDO, p)).vote({ escrow: s.escrow, milestone: 0, member: pub(p), split: verdict, reason_uri: `ipfs://reason-${p}` }))
  }
  const by = await client(LAUDO, 'bystander')
  s.attacks.outsiderVote = await refused(() => by.vote({ escrow: s.escrow, milestone: 0, member: pub('bystander'), split: verdict, reason_uri: '' }))
  s.attacks.voteForPanelMember = await refused(async () => (await client(LAUDO, 'panel2')).vote({ escrow: s.escrow, milestone: 0, member: pub('panel2'), split: sorted([[pub('panel2'), 10000]]), reason_uri: '' }))
  // Someone calls the escrow naming Laudo as resolver. Simulate with signatures
  // enforced: it needs Laudo's contract address to authorize, which no key can do.
  {
    const asImpostor = await client(s.escrow, 'bystander')
    const t = await asImpostor.resolve_dispute({ dispute_resolver: LAUDO, distributions: sorted([[pub('bystander'), AMOUNT]]) })
    const op = t.built.operations[0]
    const bare = new TransactionBuilder(await server.getAccount(pub('bystander')), { fee: '1000000', networkPassphrase: PASS })
      .addOperation(Operation.invokeHostFunction({ func: op.func, auth: [] }))
      .setTimeout(60).build()
    const sim = await server.simulateTransaction(bare, undefined, 'enforce')
    const err = String(sim.error ?? '')
    s.attacks.callEscrowAsLaudo = err ? (err.match(/Error\((\w+), (\w+)\)/) ?? [err.slice(0, 60)])[0] : 'NOT REFUSED'
  }
  const f0 = await balance(pub('freelancer')), c0 = await balance(pub('client'))
  s.txs.execute = await send(await by.execute({ escrow: s.escrow, milestone: 0 }))
  s.attacks.executeTwice = await refused(() => by.execute({ escrow: s.escrow, milestone: 0 }))
  const cs = unwrap((await by.get_case({ escrow: s.escrow, milestone: 0 })).result)
  s.outcome = cs.outcome.tag
  s.freelancerGot = fmt((await balance(pub('freelancer'))) - f0)
  s.clientGot = fmt((await balance(pub('client'))) - c0)
  log(`\n== SingleMain: 2 of 3 panel members voted 70/30; a bystander executed -> ${s.outcome}: freelancer +${s.freelancerGot} XLM, client +${s.clientGot} XLM ${tx(s.txs.execute)}`)
  log(`   refused: outsider vote -> ${s.attacks.outsiderVote}; vote paying a panel member -> ${s.attacks.voteForPanelMember}; calling the escrow as Laudo -> ${s.attacks.callEscrowAsLaudo}; execute twice -> ${s.attacks.executeTwice}`)
}

await until(m.openedAt + (2 * WINDOW + 8) * 1000)
{
  const by = await client(LAUDO, 'bystander')
  const c0 = await balance(pub('client'))
  m.txs.execute = await send(await by.execute({ escrow: m.escrow, milestone: 0 }))
  const cs = unwrap((await by.get_case({ escrow: m.escrow, milestone: 0 })).result)
  m.outcome = cs.outcome.tag
  m.clientGot = fmt((await balance(pub('client'))) - c0)
  m.leftInEscrow = fmt(await balance(m.escrow))
  log(`\n== MultiMain: nobody voted -> ${m.outcome} for milestone 0: client refunded +${m.clientGot} XLM; ${m.leftInEscrow} XLM (milestone 1) untouched in escrow ${tx(m.txs.execute)}`)
}

// The receiver deletes its account (merging it into the bystander's).
{
  const acct = await server.getAccount(ghost.publicKey())
  const merge = new TransactionBuilder(acct, { fee: '1000', networkPassphrase: PASS })
    .addOperation(Operation.accountMerge({ destination: pub('bystander') }))
    .setTimeout(60).build()
  merge.sign(ghost)
  const r = await server.sendTransaction(merge)
  for (let i = 0; i < 20 && (await server.getTransaction(r.hash)).status !== 'SUCCESS'; i++) await wait(1000)
  g.txs.receiverDeletesAccount = r.hash
  log(`\n   the MultiDevelop receiver deleted its account, so it cannot receive: ${tx(r.hash)}`)
}
await until(g.openedAt + (2 * WINDOW + 8) * 1000)
{
  const by = await client(LAUDO, 'bystander')
  g.txs.execute = await send(await by.execute({ escrow: g.escrow, milestone: 0 }))
  const cs = unwrap((await by.get_case({ escrow: g.escrow, milestone: 0 })).result)
  g.outcome = cs.outcome.tag
  g.held = fmt(getIn(cs.held, ghost.publicKey()))
  g.attacks = { claimWhileAccountGone: await refused(() => by.claim({ escrow: g.escrow, milestone: 0, to: ghost.publicKey() })) }
  log(`\n== MultiDevelop: the receiver can't receive -> award paid anyway (${g.outcome}); Laudo holds ${g.held} XLM for it ${tx(g.txs.execute)}`)
  await friendbot(ghost.publicKey())
  const before = await balance(ghost.publicKey())
  g.txs.claim = await send(await by.claim({ escrow: g.escrow, milestone: 0, to: ghost.publicKey() }))
  g.claimed = fmt((await balance(ghost.publicKey())) - before)
  log(`   claim while the account is gone -> ${g.attacks.claimWhileAccountGone}; once it was recreated a bystander claimed it: +${g.claimed} XLM ${tx(g.txs.claim)}`)
}

record.finishedAt = new Date().toISOString()
mkdirSync(`${ROOT}docs/runs`, { recursive: true })
const out = `${ROOT}docs/runs/laudo2-testnet-${record.startedAt.slice(0, 10)}.json`
writeFileSync(out, JSON.stringify(record, (k, v) => (typeof v === 'bigint' ? v.toString() : v instanceof Map ? Object.fromEntries(v) : v), 2))
log(`\nRecord written to ${out.replace(ROOT, '')}`)
