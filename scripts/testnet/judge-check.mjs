// Read-only check of every claim in the README that can be checked on chain.
// No wallet, no keys, nothing is written. About 20 seconds.
//
//   cd scripts/testnet && npm ci && node judge-check.mjs
//
// It checks:
//   1. the Laudo contract on testnet runs the code in this repo (wasm sha256),
//   2. the Trustless Work escrow code vendored for the tests is byte-for-byte what is pinned,
//      and the multi-release build is the one live on Stellar mainnet,
//   3. every case in docs/runs: the escrow runs a known Trustless Work build, Laudo's own record
//      of the case shows the recorded outcome, and every listed transaction succeeded.
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Address, Contract, Keypair, TransactionBuilder, nativeToScVal, rpc, scValToNative, xdr } from '@stellar/stellar-sdk'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const LAUDO = 'CASDIJ7I7EWWUJMDA32PHAHDWBYCIUL5DVKWCKTY2LCK2IUUDFLE2R65'
const LAUDO_WASM = '8f3b02f41143971ffef35fdd81757b390703680683f001080017311364a04b85'
const NET = {
  testnet: { rpc: new rpc.Server('https://soroban-testnet.stellar.org'), pass: 'Test SDF Network ; September 2015', horizon: 'https://horizon-testnet.stellar.org' },
  mainnet: { rpc: new rpc.Server('https://mainnet.sorobanrpc.com'), pass: 'Public Global Stellar Network ; September 2015' },
}

let pass = 0, fail = 0
const ok = (label, good, detail = '') => {
  good ? pass++ : fail++
  console.log(`${good ? '✓' : '✗'} ${label}${detail ? `  (${detail})` : ''}`)
}
const sha = (buf) => createHash('sha256').update(buf).digest('hex')

// --- 1. Laudo on testnet runs this repo's code
const deployed = await NET.testnet.rpc.getContractWasmByContractId(LAUDO)
ok('Laudo on testnet runs the published wasm', sha(deployed) === LAUDO_WASM, `${LAUDO.slice(0, 6)}… = ${LAUDO_WASM.slice(0, 12)}…`)
const local = join(ROOT, 'target', 'wasm32v1-none', 'release', 'laudo.wasm')
if (existsSync(local)) ok('Your local build matches it', sha(readFileSync(local)) === LAUDO_WASM, 'stellar contract build')
else console.log('· No local build found; run `stellar contract build` to compare your own')

// --- 2. Vendored Trustless Work code
const vend = join(ROOT, 'vendor', 'trustless-work')
const sums = readFileSync(join(vend, 'SHA256SUMS'), 'utf8').trim().split('\n').map((l) => l.split(/\s+/))
const builds = {}
for (const [h, f] of sums) {
  builds[h] = f
  ok(`Vendored ${f} matches its pinned hash`, sha(readFileSync(join(vend, f))) === h)
}
const multi = sums.find(([, f]) => f === 'escrow_multi_release_v2.wasm')[0]
const code = await NET.mainnet.rpc.getLedgerEntries(xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: Buffer.from(multi, 'hex') })))
ok('That multi-release build is live on Stellar mainnet', code.entries.length === 1, `wasm ${multi.slice(0, 12)}…`)

// --- 3. Every recorded case
async function read(id, method, args) {
  const src = Keypair.random().publicKey()
  const tx = new TransactionBuilder(new (await import('@stellar/stellar-sdk')).Account(src, '0'), { fee: '100', networkPassphrase: NET.testnet.pass })
    .addOperation(new Contract(id).call(method, ...args)).setTimeout(30).build()
  const sim = await NET.testnet.rpc.simulateTransaction(tx)
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error)
  return scValToNative(sim.result.retval)
}
async function txOk(hash) {
  const r = await fetch(`${NET.testnet.horizon}/transactions/${hash}`)
  return r.ok && (await r.json()).successful === true
}
const OUTCOME = { Settled: 'Settled', PanelDecision: 'PanelDecision', DefaultApplied: 'DefaultApplied',
  'Settled between you': 'Settled', 'The panel decided': 'PanelDecision', 'The default split was paid': 'DefaultApplied' }

const runs = []
for (const f of readdirSync(join(ROOT, 'docs', 'runs')).filter((f) => f.endsWith('.json')).sort()) {
  const rec = JSON.parse(readFileSync(join(ROOT, 'docs', 'runs', f), 'utf8'))
  if (rec.runs) for (const [kind, r] of Object.entries(rec.runs)) runs.push({ file: f, label: kind, ...r })
  else runs.push({ file: f, label: rec.ending === "walk-away" ? "Try it live, left open, closed by the keeper" : `Try it live (${rec.ending})`, ...rec })
}
for (const r of runs) {
  const wasm = sha(await NET.testnet.rpc.getContractWasmByContractId(r.escrow))
  ok(`${r.label}: escrow runs a Trustless Work build`, !!builds[wasm], builds[wasm] ?? wasm.slice(0, 12))
  let c = null
  for (const m of [0, 1]) {
    c = await read(LAUDO, 'get_case', [new Address(r.escrow).toScVal(), nativeToScVal(m, { type: 'u32' })])
    if (c) break
  }
  const got = c ? (Array.isArray(c.outcome) ? c.outcome[0] : c.outcome?.tag ?? c.outcome) : 'no case'
  ok(`${r.label}: Laudo's record shows ${OUTCOME[r.outcome]}`, got === OUTCOME[r.outcome], got)
  const hashes = Object.values(r.txs)
  const good = (await Promise.all(hashes.map(txOk))).filter(Boolean).length
  ok(`${r.label}: all ${hashes.length} transactions succeeded`, good === hashes.length, `${good}/${hashes.length}, ${r.file}`)
}

console.log(`\n${pass}/${pass + fail} checks passed`)
process.exit(fail ? 1 : 0)
