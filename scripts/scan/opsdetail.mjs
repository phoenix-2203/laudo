import fs from 'fs'
import { xdr, scValToNative, Address } from '@stellar/stellar-sdk'
const ops = JSON.parse(fs.readFileSync('fee_ops.json'))
const out = []
let i = 0, fails = 0
async function worker() {
  while (i < ops.length) {
    const o = ops[i++]
    try {
      const r = await (await fetch(`https://horizon.stellar.org/operations/${o.op}`)).json()
      let contract = null, fn = null
      if (r.type === 'invoke_host_function' && r.parameters) {
        const vals = r.parameters.map((p) => { try { return scValToNative(xdr.ScVal.fromXDR(p.value, 'base64')) } catch { return null } })
        contract = typeof vals[0] === 'string' ? vals[0] : vals[0]?.toString?.()
        fn = vals[1]
      }
      out.push({ ...o, type: r.type, contract, fn, tx: r.transaction_hash, source: r.source_account })
    } catch (e) { fails++; out.push({ ...o, err: String(e) }) }
  }
}
await Promise.all(Array.from({ length: 6 }, worker))
console.error('done', out.length, 'fails', fails)
fs.writeFileSync('fee_ops_detail.json', JSON.stringify(out))
