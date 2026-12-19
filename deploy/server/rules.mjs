// What the relayer will pay for, and what a published panel must look like.
// Kept separate from server.mjs so the tests can check them without a network.
import { Address, StrKey, xdr } from '@stellar/stellar-sdk'

export const MAX_PANEL = 9

/**
 * The relayer becomes the transaction's source and pays its fee, so it must only ever carry
 * calls into Laudo (or Passkey Kit's wallet deploy), and never an authorization that would
 * count as its own: every auth entry must belong to some other address.
 * Returns null when allowed, or the reason it isn't.
 */
export function relayRefusal(op, { laudo, walletWasm }) {
  if (!op || op.type !== 'invokeHostFunction') return 'Only one contract call can be relayed.'
  const f = op.func
  const kind = f.switch().name
  if (kind === 'hostFunctionTypeInvokeContract') {
    const target = Address.fromScAddress(f.invokeContract().contractAddress()).toString()
    if (target !== laudo) return 'The relayer only pays for calls to Laudo.'
  } else if (kind === 'hostFunctionTypeCreateContract' || kind === 'hostFunctionTypeCreateContractV2') {
    const args = kind === 'hostFunctionTypeCreateContract' ? f.createContract() : f.createContractV2()
    const exe = args.executable()
    if (exe.switch().name !== 'contractExecutableWasm' || exe.wasmHash().toString('hex') !== walletWasm) {
      return 'The relayer only deploys Passkey Kit wallets.'
    }
  } else {
    return 'That kind of call isn’t relayed.'
  }
  for (const a of op.auth ?? []) {
    if (a.credentials().switch().name !== 'sorobanCredentialsAddress') return 'Every authorization must be signed by its own address.'
  }
  return null
}

/**
 * True if any authorization would be satisfied by the transaction's source account, which is
 * the relayer. A relayed call arriving without signed auth gets its auth from simulation; if
 * the call names the relayer as a party or panel member, that auth would be the relayer's own.
 */
export function usesSourceAuth(auth) {
  return (auth ?? []).some((a) => a.credentials().switch().name === 'sorobanCredentialsSourceAccount')
}

export function panelProblems(p) {
  const out = []
  const isAcct = (a) => typeof a === 'string' && (StrKey.isValidEd25519PublicKey(a) || StrKey.isValidContract(a))
  const name = typeof p?.name === 'string' ? p.name.trim() : ''
  if (!name || name.length > 60 || /[\u0000-\u001f<>]|:\/\//.test(name)) out.push('name')
  const m = Array.isArray(p?.members) ? p.members : []
  if (m.length === 0 || m.length > MAX_PANEL) out.push('size')
  if (m.some((x) => !isAcct(x))) out.push('address')
  if (new Set(m).size !== m.length) out.push('duplicate')
  const q = p?.quorum
  if (!Number.isInteger(q) || q * 2 <= m.length || q > m.length) out.push('quorum')
  for (const d of [p?.evidenceDays, p?.voteDays]) if (!Number.isInteger(d) || d < 1 || d > 90) { out.push('days'); break }
  if (!Number.isInteger(p?.defaultToProvider) || p.defaultToProvider < 0 || p.defaultToProvider > 100) out.push('split')
  return out
}

export const cleanPanel = (p) => ({
  name: p.name.trim(),
  members: p.members,
  quorum: p.quorum,
  evidenceDays: p.evidenceDays,
  voteDays: p.voteDays,
  defaultToProvider: p.defaultToProvider,
})

// Make it easy for the tests to build ops
export { xdr }
