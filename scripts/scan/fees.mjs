const F = 'GBWWSOATPLIC72ZBOIM7WJCT7VCAHNWW4QUBZ2H4FORMCCIUM5ZVKSZN'
let url = `https://horizon.stellar.org/accounts/${F}/effects?limit=200&order=asc`
const ops = new Map()
let n = 0
for (let i = 0; i < 400 && url; i++) {
  const r = await (await fetch(url)).json()
  const recs = r._embedded?.records ?? []
  for (const e of recs) {
    if (e.type !== 'account_credited') continue
    n++
    const op = e._links.operation.href.split('/').pop()
    const x = ops.get(op) ?? { amount: 0, asset: e.asset_code ?? 'XLM', at: e.created_at }
    x.amount += Number(e.amount); ops.set(op, x)
  }
  if (recs.length < 200) break
  url = r._links.next.href
}
console.error('credits', n, 'operations', ops.size)
console.log(JSON.stringify([...ops].map(([op, x]) => ({ op, ...x }))))
