// Laudo keeper: closes cases that are ready to close, and keeps an index of every case.
//
//   cd scripts/testnet && npm ci && node keeper.mjs            # close every ready case
//   node keeper.mjs --dry                                      # only list what it would close
//
// Laudo's `execute` can be called by anyone. A case is ready when a quorum of the panel has
// voted for the same split, or when the voting window has passed (the default split applies).
// The keeper finds cases from Laudo's own "opened" events, simulates `execute` on each open
// one, and sends it only when the simulation succeeds.
//
// The index. Testnet RPC keeps only about a week of events, so the keeper writes every case it
// has seen, with its parties and outcome, to an index file (KEEPER_STATE, default
// keeper-index.json). The GitHub Action keeps that file on the repo's `data` branch, where the
// website's History page reads it. Each entry is re-read from the chain until the case closes.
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
const STATE = process.env.KEEPER_STATE || join(HERE, 'keeper-index.json')
const DRY = process.argv.includes('--dry')
const laudo = new Contract(LAUDO)

// 1. Every case seen so far
const cases = new Map()
const keyOf = (escrow, m) => `${escrow}:${m}`
if (existsSync(STATE)) {
  const raw = JSON.parse(readFileSync(STATE, 'utf8'))
  for (const c of Array.isArray(raw) ? raw : raw.cases ?? []) cases.set(keyOf(c.escrow, c.milestone), c)
}

// 2. New cases from Laudo's "opened" events, as far back as the RPC keeps them
const latest = (await RPC.getLatestLedger()).sequence
const health = await RPC.getHealth().catch(() => ({}))
const startLedger = Math.max((health.oldestLedger ?? latest - 120_000) + 10, latest - 120_000)
let cursor
let added = 0
for (let page = 0; page < 500; page++) {
  const req = { filters: [{ type: 'contract', contractIds: [LAUDO] }], limit: 200 }
  const res = await RPC.getEvents(cursor ? { ...req, cursor } : { ...req, startLedger })
  for (const ev of res.events) {
    const topics = ev.topic.map((t) => { try { return scValToNative(t) } catch { return null } })
    if (topics[0] !== 'laudo' || topics[1] !== 'opened') continue
    const escrow = topics[2]
    const milestone = Number(scValToNative(ev.value).milestone)
    const k = keyOf(escrow, milestone)
    if (!cases.has(k)) { cases.set(k, { escrow, milestone, openedAt: Math.floor(Date.parse(ev.ledgerClosedAt) / 1000), outcome: 'Open' }); added++ }
  }
  // The RPC scans a limited range per request, so a short page doesn't mean the end:
  // keep going until the cursor reaches the latest ledger.
  cursor = res.cursor
  const at = cursor ? Number(BigInt(cursor.split('-')[0]) >> 32n) : latest
  if (!cursor || at >= (res.latestLedger ?? latest)) break
}

// 3. Re-read every case that isn't closed yet
async function sim(method, args, source) {
  const acct = source ? await RPC.getAccount(source) : new (await import('@stellar/stellar-sdk')).Account(Keypair.random().publicKey(), '0')
  const tx = new TransactionBuilder(acct, { fee: '1000000', networkPassphrase: PASS })
    .addOperation(laudo.call(method, ...args)).setTimeout(60).build()
  return { tx, sim: await RPC.simulateTransaction(tx) }
}
const args = (c) => [new Address(c.escrow).toScVal(), nativeToScVal(c.milestone, { type: 'u32' })]
async function refresh(c) {
  const { sim: s } = await sim('get_case', args(c))
  if (rpc.Api.isSimulationError(s)) return false
  const k = scValToNative(s.result.retval)
  c.outcome = Array.isArray(k.outcome) ? k.outcome[0] : k.outcome
  c.client = k.client
  c.provider = k.provider
  c.openedAt = Number(k.opened_at)
  c.voteDeadline = Number(k.vote_deadline)
  const paid = k.paid instanceof Map ? [...k.paid] : Object.entries(k.paid ?? {})
  c.paid = Object.fromEntries(paid.map(([a, v]) => [String(a), String(v)]))
  return true
}
const open = []
for (const c of cases.values()) {
  if (c.outcome && c.outcome !== 'Open' && c.client) continue
  if (await refresh(c) && c.outcome === 'Open') open.push(c)
}
console.log(`Laudo ${LAUDO.slice(0, 6)}…: ${cases.size} case(s) indexed (${added} new), ${open.length} open`)

// 4. Close the ready ones
const now = Math.floor(Date.now() / 1000)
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
  if (good) { c.closedBy = sent.hash; await refresh(c); closed.push(c) }
}

// 5. Write the index: newest first, no timestamp of its own, so an unchanged index is byte-identical
const list = [...cases.values()].sort((a, b) => b.openedAt - a.openedAt || a.escrow.localeCompare(b.escrow))
const fields = ['escrow', 'milestone', 'openedAt', 'voteDeadline', 'outcome', 'client', 'provider', 'paid', 'closedBy']
const out = list.map((c) => Object.fromEntries(fields.filter((f) => c[f] !== undefined).map((f) => [f, c[f]])))
writeFileSync(STATE, JSON.stringify({ network: 'testnet', laudo: LAUDO, cases: out }, null, 1) + '\n')
console.log(`Done: ${closed.length} closed, ${out.filter((c) => c.outcome === 'Open').length} still open, index at ${STATE}`)
if (process.env.GITHUB_STEP_SUMMARY && closed.length) {
  const lines = closed.map((c) => `- \`${c.escrow}\` #${c.milestone}: [tx](https://stellar.expert/explorer/testnet/tx/${c.closedBy})`)
  writeFileSync(process.env.GITHUB_STEP_SUMMARY, `### Laudo keeper closed ${closed.length} case(s)\n${lines.join('\n')}\n`, { flag: 'a' })
}
