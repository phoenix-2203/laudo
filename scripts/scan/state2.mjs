import fs from 'fs'
import { rpc, Contract, Account, TransactionBuilder, Networks, scValToNative, nativeToScVal, Address } from '@stellar/stellar-sdk'
const RPCS = ['https://mainnet.sorobanrpc.com','https://soroban-rpc.mainnet.stellar.gateway.fm','https://rpc.lightsail.network'].map((u) => new rpc.Server(u))
let rr = 0
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const src = new Account('GBWWSOATPLIC72ZBOIM7WJCT7VCAHNWW4QUBZ2H4FORMCCIUM5ZVKSZN', '0')
const prev = JSON.parse(fs.readFileSync('escrows.json'))
const keep = prev.filter((o) => !o.err && !o.balErr)
const ids = prev.filter((o) => o.err || o.balErr).map((o) => o.id)
async function call(id, fn, args = []) {
  const tx = new TransactionBuilder(src, { fee: '100', networkPassphrase: Networks.PUBLIC }).addOperation(new Contract(id).call(fn, ...args)).setTimeout(30).build()
  let r
  for (let a = 0; ; a++) {
    const s = RPCS[rr++ % RPCS.length]
    try { r = await s.simulateTransaction(tx); break } catch (e) { if (a > 6 || !/429|ECONN|timeout|5\d\d/.test(String(e.message))) throw e; await sleep(800 * (a + 1)) }
  }
  if (rpc.Api.isSimulationError(r)) throw new Error(r.error.slice(0, 160))
  return scValToNative(r.result.retval)
}
const big = (k, v) => (typeof v === 'bigint' ? v.toString() : v)
const out = [...keep]; let i = 0
async function worker() {
  while (i < ids.length) {
    const id = ids[i++]
    const rec = { id }
    try { rec.escrow = await call(id, 'get_escrow') } catch (e) { rec.err = String(e.message) }
    try {
      const token = rec.escrow?.trustline?.address
      if (token) rec.balance = await call(token, 'balance', [nativeToScVal(Address.fromString(id), { type: 'address' })])
    } catch (e) { rec.balErr = String(e.message).slice(0, 100) }
    out.push(rec)
  }
}
await Promise.all(Array.from({ length: 3 }, worker))
fs.writeFileSync('escrows.json', JSON.stringify(out, big))
console.error('read', out.length, 'errors', out.filter((o) => o.err).length)
