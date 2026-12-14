// Reflector price oracle (https://reflector.network), read-only.
// Two feeds per network: crypto prices in USD, and fiat exchange rates against USD.
// Prices have 14 decimals. Used to show what an escrow is worth in a local currency.
import { xdr } from '@stellar/stellar-sdk'
import type { Net } from '../config'
import { read } from './chain'

export const REFLECTOR: Record<Net, { crypto: string; fiat: string }> = {
  testnet: { crypto: 'CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63', fiat: 'CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W' },
  mainnet: { crypto: 'CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN', fiat: 'CBKGPWGKSKZF52CFHMTRR23TBWTPMRDIYZ4O2P5VS65BMHYH4DXMCJZC' },
}

/** Currencies to offer, in this order, when the feed has them. */
export const PREFERRED = ['USD', 'EUR', 'BRL', 'MXN', 'ARS', 'CLP', 'COP', 'PEN', 'TRY', 'NGN', 'KES', 'ZAR', 'INR', 'PHP', 'GBP']

const other = (code: string) => xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('Other'), xdr.ScVal.scvSymbol(code)])
const SCALE = 1e14

interface PriceData { price: bigint; timestamp: bigint }

async function last(contract: string, net: Net, code: string): Promise<{ value: number; at: number } | null> {
  const p = await read<PriceData | null | undefined>(net, contract, 'lastprice', [other(code)])
  if (!p) return null
  return { value: Number(p.price) / SCALE, at: Number(p.timestamp) }
}

const cache = new Map<string, Promise<unknown>>()
const once = <T,>(k: string, f: () => Promise<T>) => {
  if (!cache.has(k)) cache.set(k, f().catch((err) => { cache.delete(k); throw err }))
  return cache.get(k) as Promise<T>
}

/** Fiat codes this network's feed can convert to, USD first. */
export function currencies(net: Net): Promise<string[]> {
  return once(`cur:${net}`, async () => {
    const list = await read<[string, string][]>(net, REFLECTOR[net].fiat, 'assets')
    const have = new Set(list.map((a) => String(a[1])))
    return PREFERRED.filter((c) => c === 'USD' || have.has(c))
  })
}

/** Price of one unit of `symbol` (XLM, USDC, EURC…) in `fiat`, and when Reflector last updated it. */
export function priceIn(net: Net, symbol: string, fiat: string): Promise<{ price: number; at: number } | null> {
  return once(`p:${net}:${symbol}:${fiat}`, async () => {
    const usd = await last(REFLECTOR[net].crypto, net, symbol === 'native' ? 'XLM' : symbol)
    if (!usd) return null
    if (fiat === 'USD') return { price: usd.value, at: usd.at }
    const rate = await last(REFLECTOR[net].fiat, net, fiat) // USD per one unit of fiat
    if (!rate || !rate.value) return null
    return { price: usd.value / rate.value, at: Math.min(usd.at, rate.at) }
  })
}
