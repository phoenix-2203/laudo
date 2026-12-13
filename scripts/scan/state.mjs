import fs from 'fs'
import { rpc, Contract, Account, TransactionBuilder, Networks, scValToNative, nativeToScVal, Address } from '@stellar/stellar-sdk'
const s = new rpc.Server('https://mainnet.sorobanrpc.com')
const src = new Account('GBWWSOATPLIC72ZBOIM7WJCT7VCAHNWW4QUBZ2H4FORMCCIUM5ZVKSZN', '0')
const ids = [...new Set(JSON.parse(fs.readFileSync('fee_ops_detail.json')).map((o) => o.contract).filter(Boolean))]
async function call(id, fn, args = []) {
  const tx = new TransactionBuilder(src, { fee: '100', networkPassphrase: Networks.PUBLIC }).addOperation(new Contract(id).call(fn, ...args)).setTimeout(30).build()
  const r = await s.simulateTransaction(tx)
  if (rpc.Api.isSimulationError(r)) throw new Error(r.error.slice(0, 160))
  return scValToNative(r.result.retval)
}
const big = (k, v) => (typeof v === 'bigint' ? v.toString() : v)
const out = []; let i = 0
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
await Promise.all(Array.from({ length: 6 }, worker))
fs.writeFileSync('escrows.json', JSON.stringify(out, big))
console.error('read', out.length, 'errors', out.filter((o) => o.err).length)
