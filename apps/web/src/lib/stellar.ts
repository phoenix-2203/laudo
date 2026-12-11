import { toMap } from './maps'
import {
  Account, Address, BASE_FEE, Contract, Keypair, TransactionBuilder, nativeToScVal, rpc, scValToNative, xdr,
} from '@stellar/stellar-sdk'
import { Client as LaudoClient, type Case, type Registration } from '@laudo/client'
import { config } from '../config'
import { signTransaction } from './wallet'

export const server = new rpc.Server(config.rpcUrl, { allowHttp: config.rpcUrl.startsWith('http://') })

/** Read-only contract call through simulation. Returns the decoded native value. */
export async function read<T = unknown>(contractId: string, method: string, args: xdr.ScVal[] = []): Promise<T> {
  const source = new Account(Keypair.random().publicKey(), '0')
  const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: config.passphrase })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(30)
    .build()
  const sim = await server.simulateTransaction(tx)
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error)
  const ret = sim.result?.retval
  if (!ret) throw new Error(`${method} returned nothing`)
  return scValToNative(ret) as T
}

/** The parts of a Trustless Work escrow Laudo looks at. Works for v1 and v2 layouts. */
export interface EscrowView {
  id: string
  title: string
  engagementId: string
  amount: bigint
  token: string
  admin: string
  platform: string
  receiver: string
  approvers: string[]
  serviceProviders: string[]
  resolvers: string[]
  disputed: boolean
  resolved: boolean
  released: boolean
  reason: string
  version: 'v1' | 'v2'
}

type Raw = Record<string, any>

export function toEscrowView(id: string, e: Raw): EscrowView {
  const r: Raw = e.roles ?? {}
  const v2 = Array.isArray(r.dispute_resolvers)
  const list = (x: unknown) => (Array.isArray(x) ? (x as string[]) : x ? [x as string] : [])
  return {
    id,
    title: e.title ?? '',
    engagementId: e.engagement_id ?? '',
    amount: BigInt(e.amount ?? 0),
    token: e.trustline?.address ?? e.trustline?.token ?? '',
    admin: r.admin ?? '',
    platform: r.platform_address ?? r.platform ?? '',
    receiver: r.receiver ?? '',
    approvers: list(r.approvers ?? r.approver),
    serviceProviders: list(r.service_providers ?? r.service_provider),
    resolvers: list(v2 ? r.dispute_resolvers : r.dispute_resolver),
    disputed: Boolean(e.dispute?.is_disputed ?? e.flags?.disputed),
    resolved: Boolean(e.dispute?.resolved ?? e.flags?.resolved),
    released: Boolean(e.released ?? e.flags?.released),
    reason: e.dispute?.reason ?? '',
    version: v2 ? 'v2' : 'v1',
  }
}

export async function getEscrow(id: string): Promise<EscrowView> {
  return toEscrowView(id, await read<Raw>(id, 'get_escrow'))
}

export async function tokenBalance(token: string, holder: string): Promise<bigint> {
  if (!token) return 0n
  return BigInt(await read(token, 'balance', [nativeToScVal(Address.fromString(holder))]))
}

export async function tokenSymbol(token: string): Promise<string> {
  if (!token) return ''
  try {
    const sym = String(await read(token, 'symbol'))
    return sym === 'native' ? 'XLM' : sym
  } catch { return '' }
}

export function laudo(publicKey?: string) {
  if (!config.laudoId) throw new Error('No Laudo contract configured. Set VITE_LAUDO_ID.')
  return new LaudoClient({
    contractId: config.laudoId,
    networkPassphrase: config.passphrase,
    rpcUrl: config.rpcUrl,
    publicKey,
    signTransaction,
  })
}

/** Registration and case for an escrow, or null where none exists yet. */
export async function getLaudoState(escrow: string): Promise<{ registration: Registration | null; case: Case | null }> {
  if (!config.laudoId) return { registration: null, case: null }
  const c = laudo()
  const [reg, cs] = await Promise.all([c.get_registration({ escrow }), c.get_case({ escrow })])
  const r = reg.result.isOk() ? reg.result.unwrap() : null
  const k = cs.result.isOk() ? cs.result.unwrap() : null
  return {
    registration: r && { ...r, terms: { ...r.terms, default_split: toMap(r.terms.default_split as any) } },
    case: k && { ...k, paid: toMap(k.paid as any), votes: k.votes.map((v) => ({ ...v, split: toMap(v.split as any) })) },
  }
}

export const isValidContractId = (s: string) => {
  try { Address.fromString(s); return s.startsWith('C') } catch { return false }
}
