import { Address } from '@stellar/stellar-sdk'

// The generated bindings return a contract Map as an array of [key, value] pairs.
export function toMap<K, V>(x: Map<K, V> | [K, V][] | null | undefined): Map<K, V> {
  if (!x) return new Map()
  return x instanceof Map ? x : new Map(x)
}

// Order of an address key in a Soroban map: accounts before contracts, then raw bytes.
function addressKey(a: string): string {
  const sc = Address.fromString(a).toScAddress()
  const kind = sc.switch().value
  const bytes = kind === 0 ? sc.accountId().ed25519() : sc.contractId()
  return `${kind}:${Array.from(bytes as Uint8Array, (b) => b.toString(16).padStart(2, '0')).join('')}`
}

// Soroban rejects maps whose keys are out of order, and the SDK sends entries in
// insertion order, so sort address-keyed maps before sending them.
export function sortedByAddress<V>(m: Map<string, V>): Map<string, V> {
  return new Map([...m.entries()].sort(([a], [b]) => (addressKey(a) < addressKey(b) ? -1 : 1)))
}
