// Laudo keeper: closes cases that are ready to close, so nobody has to remember to.
//
//   cd scripts/testnet && npm ci && node keeper.mjs            # close every ready case
//   node keeper.mjs --dry                                      # only list what it would close
//
// Laudo's `execute` can be called by anyone. A case is ready when a quorum of the panel has
// voted for the same split, or when the voting window has passed (the default split applies).
// The keeper finds cases from Laudo's own "opened" events, plus any cases it saw on earlier
// runs (keeper-cases.json, kept between runs by the GitHub Action's cache), simulates
// `execute` on each open one, and sends it only when the simulation succeeds.
//
// It holds no keys from anyone: on testnet it makes a fresh account with Friendbot on every
// run to pay the fees. It can't choose the outcome; the contract decides that.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Address, Contract, Keypair, TransactionBuilder, nativeToScVal, rpc, scValToNative } from '@stellar/stellar-sdk'

const HERE = dirname(fileURLToPath(import.meta.url))
const LAUDO = process.env.LAUDO_ID || 'CASDIJ7I7EWWUJMDA32PHAHDWBYCIUL5DVKWCKTY2LCK2IUUDFLE2R65'
const RPC = new rpc.Server(process.env.RPC_URL || 'https://soroban-testnet.stellar.org')
const PASS = 'Test SDF Network ; September 2015'
const STATE = process.env.KEEPER_STATE || join(HERE, 'keeper-cases.json')
const DRY = process.argv.includes('--dry')
const laudo = new Contract(LAUDO)

// 1. Cases we already know about
const known = new Map()
const keyOf = (escrow, m) => `${escrow}:${m}`
if (existsSync(STATE)) for (const c of JSON.parse(readFileSync(STATE, 'utf8'))) known.set(keyOf(c.escrow, c.milestone), c)

// 2. New cases from Laudo's "opened" events, as far back as the RPC keeps them
const latest = (await RPC.getLatestLedger()).sequence
const health = await RPC.getHealth().catch(() => ({}))
let startLedger = Math.max((health.oldestLedger ?? latest - 120_000) + 10, latest - 120_000)
let cursor
for (let page = 0; page < 500; page++) {
  const req = { filters: [{ type: 'contract', contractIds: [LAUDO] }], limit: 200 }
  const res = await RPC.getEvents(cursor ? { ...req, cursor } : { ...req, startLedger })
  for (const ev of res.events) {
    const topics = ev.topic.map((t) => { try { return scValToNative(t) } catch { return null } })
    if (topics[0] !== 'laudo' || topics[1] !== 'opened') continue
    const escrow = topics[2]
    const { milestone } = scValToNative(ev.value)
    const k = keyOf(escrow, milestone)
    if (!known.has(k)) known.set(k, { escrow, milestone: Number(milestone) })
  }
  // The RPC scans a limited range per request, so a short page doesn't mean the end:
  // keep going until the cursor reaches the latest ledger.
  cursor = res.cursor
  const at = cursor ? Number(BigInt(cursor.split('-')[0]) >> 32n) : latest
  if (!cursor || at >= (res.latestLedger ?? latest)) break
}

// 3. Read each case; keep the open ones
async function sim(method, args, source) {
  const acct = source ? await RPC.getAccount(source) : new (await import('@stellar/stellar-sdk')).Account(Keypair.random().publicKey(), '0')
  const tx = new TransactionBuilder(acct, { fee: '1000000', networkPassphrase: PASS })
    .addOperation(laudo.call(method, ...args)).setTimeout(60).build()
  return { tx, sim: await RPC.simulateTransaction(tx) }
}
const args = (c) => [new Address(c.escrow).toScVal(), nativeToScVal(c.milestone, { type: 'u32' })]
const now = Math.floor(Date.now() / 1000)
const open = []
for (const c of known.values()) {
  const { sim: s } = await sim('get_case', args(c))
  if (rpc.Api.isSimulationError(s)) continue
  const kase = scValToNative(s.result.retval)
  const outcome = Array.isArray(kase.outcome) ? kase.outcome[0] : kase.outcome
  if (outcome !== 'Open') { known.delete(keyOf(c.escrow, c.milestone)); continue }
  c.voteDeadline = Number(kase.vote_deadline)
  open.push(c)
}
console.log(`Laudo ${LAUDO.slice(0, 6)}…: ${known.size} open case(s) tracked, checking which are ready`)

// 4. Close the ready ones
let payer
const closed = []
for (const c of open) {
  const probe = await sim('execute', args(c))
  if (rpc.Api.isSimulationError(probe.sim)) {
    const wait = c.voteDeadline - now
    console.log(`· ${c.escrow.slice(0, 6)}…#${c.milestone} not ready${wait > 0 ? ` (voting closes in ${Math.ceil(wait / 60)} min)` : ''}`)
    continue
  }
  if (DRY) { console.log(`→ ${c.escrow.slice(0, 6)}…#${c.milestone} is ready (dry run, not sent)`); continue }
  if (!payer) {
    payer = Keypair.random()
    const r = await fetch(`https://friendbot.stellar.org/?addr=${payer.publicKey()}`)
    if (!r.ok) throw new Error(`Friendbot refused: ${r.status}`)
  }
  const { tx, sim: s } = await sim('execute', args(c), payer.publicKey())
  if (rpc.Api.isSimulationError(s)) { console.log(`· ${c.escrow.slice(0, 6)}… changed before sending; skipped`); continue }
  const ready = rpc.assembleTransaction(tx, s).build()
  ready.sign(payer)
  const sent = await RPC.sendTransaction(ready)
  if (sent.status === 'ERROR') { console.log(`✗ ${c.escrow.slice(0, 6)}… send failed`); continue }
  const done = await RPC.pollTransaction(sent.hash, { attempts: 30 })
  const good = done.status === 'SUCCESS'
  console.log(`${good ? '✓' : '✗'} closed ${c.escrow}#${c.milestone}  tx ${sent.hash}`)
  if (good) { closed.push({ ...c, tx: sent.hash }); known.delete(keyOf(c.escrow, c.milestone)) }
}

writeFileSync(STATE, JSON.stringify([...known.values()].map(({ escrow, milestone }) => ({ escrow, milestone })), null, 1))
console.log(`Done: ${closed.length} closed, ${known.size} still open`)
if (process.env.GITHUB_STEP_SUMMARY && closed.length) {
  const lines = closed.map((c) => `- \`${c.escrow}\` #${c.milestone}: [tx](https://stellar.expert/explorer/testnet/tx/${c.tx})`)
  writeFileSync(process.env.GITHUB_STEP_SUMMARY, `### Laudo keeper closed ${closed.length} case(s)\n${lines.join('\n')}\n`, { flag: 'a' })
}
