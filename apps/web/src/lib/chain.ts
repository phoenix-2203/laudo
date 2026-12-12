import {
  Account, Address, BASE_FEE, Contract, Keypair, StrKey, TransactionBuilder, contract, nativeToScVal, rpc, scValToNative, xdr,
} from '@stellar/stellar-sdk'
import { NETS, TW_BUILDS, type Kind, type Net } from '../config'
import { toMap } from './maps'

const servers: Partial<Record<Net, rpc.Server>> = {}
export function server(net: Net = 'testnet') {
  return (servers[net] ??= new rpc.Server(NETS[net].rpcUrl))
}

export const isContractId = (v: string) => StrKey.isValidContract(v.trim())

/** Read-only call through simulation, decoded with the contract's own spec when available. */
export async function read<T = unknown>(net: Net, contractId: string, method: string, args: xdr.ScVal[] = []): Promise<T> {
  const tx = new TransactionBuilder(new Account(Keypair.random().publicKey(), '0'), { fee: BASE_FEE, networkPassphrase: NETS[net].passphrase })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(30)
    .build()
  const sim = await server(net).simulateTransaction(tx)
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error)
  const ret = sim.result?.retval
  if (!ret) throw new Error(`${method} returned nothing`)
  return scValToNative(ret) as T
}

/** The wasm hash a contract runs, from its instance entry. */
export async function wasmHash(net: Net, contractId: string): Promise<string | null> {
  const key = xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: Address.fromString(contractId).toScAddress(),
      key: xdr.ScVal.scvLedgerKeyContractInstance(),
      durability: xdr.ContractDataDurability.persistent(),
    }),
  )
  const r = await server(net).getLedgerEntries(key)
  const exe = r.entries[0]?.val.contractData().val().instance().executable()
  if (!exe || exe.switch().name !== 'contractExecutableWasm') return null
  return exe.wasmHash().toString('hex')
}

const specClients = new Map<string, Promise<contract.Client>>()
/** A client built from the contract's on-chain spec: works for any Trustless Work build. */
export function specClient(net: Net, contractId: string, publicKey?: string) {
  const k = `${net}:${contractId}:${publicKey ?? ''}`
  if (!specClients.has(k)) {
    specClients.set(
      k,
      contract.Client.from({ contractId, rpcUrl: NETS[net].rpcUrl, networkPassphrase: NETS[net].passphrase, publicKey }),
    )
  }
  return specClients.get(k)!
}

// ------------------------------------------------------------------ escrows

export interface MilestoneView {
  index: number
  description: string
  amount: bigint | null
  receiver: string | null
  disputed: boolean
  resolved: boolean
  released: boolean
}

/** A Trustless Work escrow, any build (v1 or v2, single- or multi-release), normalized. */
export interface EscrowView {
  id: string
  net: Net
  wasm: string | null
  kind: Kind | null
  multi: boolean
  version: 'v1' | 'v2'
  title: string
  engagementId: string
  admin: string
  platform: string
  receiver: string | null
  approvers: string[]
  serviceProviders: string[]
  releaseSigners: string[]
  resolvers: string[]
  token: string
  balance: bigint
  amount: bigint
  disputed: boolean
  resolved: boolean
  released: boolean
  reason: string
  milestones: MilestoneView[]
}

type Raw = Record<string, any>
const list = (x: unknown): string[] => (Array.isArray(x) ? (x as string[]) : x ? [x as string] : [])

export function toEscrowView(net: Net, id: string, wasm: string | null, e: Raw, balance: bigint): EscrowView {
  const r: Raw = e.roles ?? {}
  const v2 = Array.isArray(r.dispute_resolvers)
  const ms: Raw[] = Array.isArray(e.milestones) ? e.milestones : []
  const multi = ms.some((m) => m.amount !== undefined || m.receiver !== undefined)
  const milestones = ms.map((m, index) => ({
    index,
    description: String(m.description ?? ''),
    amount: m.amount !== undefined ? BigInt(m.amount) : null,
    receiver: m.receiver ?? null,
    disputed: Boolean(m.dispute?.is_disputed ?? m.flags?.disputed),
    resolved: Boolean(m.dispute?.resolved ?? m.flags?.resolved),
    released: Boolean(m.released ?? m.flags?.released),
  }))
  const disputeTop: Raw = e.dispute ?? e.flags ?? {}
  let kind = wasm ? (TW_BUILDS[wasm] ?? null) : null
  if (!kind && v2) kind = multi ? 'MultiMain' : 'SingleMain'
  return {
    id,
    net,
    wasm,
    kind: v2 ? kind : null,
    multi,
    version: v2 ? 'v2' : 'v1',
    title: String(e.title ?? ''),
    engagementId: String(e.engagement_id ?? ''),
    admin: r.admin ?? '',
    platform: r.platform_address ?? r.platform ?? '',
    receiver: r.receiver ?? null,
    approvers: list(r.approvers ?? r.approver),
    serviceProviders: list(r.service_providers ?? r.service_provider),
    releaseSigners: list(r.release_signers ?? r.release_signer),
    resolvers: v2 ? list(r.dispute_resolvers) : list(r.dispute_resolver),
    token: e.trustline?.address ?? e.trustline?.token ?? '',
    balance,
    amount: BigInt(e.amount ?? milestones.reduce((s, m) => s + (m.amount ?? 0n), 0n)),
    disputed: multi ? milestones.some((m) => m.disputed && !m.resolved) : Boolean(disputeTop.is_disputed ?? disputeTop.disputed),
    resolved: multi ? milestones.length > 0 && milestones.every((m) => m.resolved || m.released) : Boolean(disputeTop.resolved),
    released: Boolean(e.released ?? e.flags?.released),
    reason: String(disputeTop.reason ?? ''),
    milestones,
  }
}

export async function getEscrow(net: Net, id: string): Promise<EscrowView> {
  const [raw, wasm] = await Promise.all([read<Raw>(net, id, 'get_escrow'), wasmHash(net, id).catch(() => null)])
  const token = raw.trustline?.address ?? raw.trustline?.token
  const balance = token ? await tokenBalance(net, token, id).catch(() => 0n) : 0n
  return toEscrowView(net, id, wasm, raw, balance)
}

export async function tokenBalance(net: Net, token: string, who: string): Promise<bigint> {
  return BigInt(await read<bigint>(net, token, 'balance', [nativeToScVal(Address.fromString(who), { type: 'address' })]))
}

const symbols = new Map<string, Promise<string>>()
export function tokenSymbol(net: Net, token: string): Promise<string> {
  const k = `${net}:${token}`
  if (!symbols.has(k)) {
    symbols.set(
      k,
      read<string>(net, token, 'symbol')
        .then((s) => (String(s) === 'native' ? 'XLM' : String(s)))
        .catch(() => ''),
    )
  }
  return symbols.get(k)!
}

// ------------------------------------------------------------------ Laudo

export type Outcome = 'Open' | 'Settled' | 'PanelDecision' | 'DefaultApplied'

export interface Registration {
  kind: Kind
  panel: string[]
  quorum: number
  evidenceSecs: number
  voteSecs: number
  defaultSplit: Map<string, number>
  parties: string[]
  client: string
  token: string
  registeredAt: number
}

export interface CaseView {
  escrow: string
  milestone: number
  client: string
  provider: string
  openedAt: number
  evidenceDeadline: number
  voteDeadline: number
  outcome: Outcome
  paid: Map<string, bigint>
  held: Map<string, bigint>
}

export interface Vote {
  member: string
  split: Map<string, number>
  reasonUri: string
  castAt: number
}

export interface Evidence {
  party: string
  uri: string
  sha256: string
  filedAt: number
}

export interface Offers {
  round: number
  clientSealed: boolean
  providerSealed: boolean
  clientBps: number | null
  providerBps: number | null
}

export interface LaudoState {
  registration: Registration | null
  case: CaseView | null
  votes: Vote[]
  evidence: Evidence[]
  offers: Offers | null
}

const esc = (a: string) => nativeToScVal(Address.fromString(a), { type: 'address' })
const u32 = (n: number) => nativeToScVal(n, { type: 'u32' })
const tag = (v: any): string => (Array.isArray(v) ? String(v[0]) : typeof v === 'object' && v ? String(v.tag ?? Object.keys(v)[0]) : String(v))
const hex = (b: any) => (b instanceof Uint8Array ? [...b].map((x) => x.toString(16).padStart(2, '0')).join('') : String(b))
const numMap = (m: any) => new Map([...toMap(m as any).entries()].map(([k, v]) => [String(k), Number(v)]))
const bigMap = (m: any) => new Map([...toMap(m as any).entries()].map(([k, v]) => [String(k), BigInt(v as any)]))

async function maybe<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p
  } catch {
    return null
  }
}

export async function getLaudoState(net: Net, escrow: string, milestone = 0, laudoId = NETS[net].laudoId): Promise<LaudoState> {
  if (!laudoId) return { registration: null, case: null, votes: [], evidence: [], offers: null }
  const [reg, c, votes, evidence, offers] = await Promise.all([
    maybe(read<Raw>(net, laudoId, 'get_registration', [esc(escrow)])),
    maybe(read<Raw>(net, laudoId, 'get_case', [esc(escrow), u32(milestone)])),
    maybe(read<Raw[]>(net, laudoId, 'get_votes', [esc(escrow), u32(milestone)])),
    maybe(read<Raw[]>(net, laudoId, 'get_evidence', [esc(escrow), u32(milestone)])),
    maybe(read<Raw>(net, laudoId, 'get_offers', [esc(escrow), u32(milestone)])),
  ])
  return {
    registration: reg && {
      kind: tag(reg.terms.kind) as Kind,
      panel: list(reg.terms.panel),
      quorum: Number(reg.terms.quorum),
      evidenceSecs: Number(reg.terms.evidence_secs),
      voteSecs: Number(reg.terms.vote_secs),
      defaultSplit: numMap(reg.terms.default_split),
      parties: list(reg.parties),
      client: String(reg.client),
      token: String(reg.token),
      registeredAt: Number(reg.registered_at),
    },
    case: c && {
      escrow: String(c.escrow),
      milestone: Number(c.milestone),
      client: String(c.client),
      provider: String(c.provider),
      openedAt: Number(c.opened_at),
      evidenceDeadline: Number(c.evidence_deadline),
      voteDeadline: Number(c.vote_deadline),
      outcome: tag(c.outcome) as Outcome,
      paid: bigMap(c.paid),
      held: bigMap(c.held),
    },
    votes: (votes ?? []).map((v) => ({ member: String(v.member), split: numMap(v.split), reasonUri: String(v.reason_uri), castAt: Number(v.cast_at) })),
    evidence: (evidence ?? []).map((e) => ({ party: String(e.party), uri: String(e.uri), sha256: hex(e.sha256), filedAt: Number(e.filed_at) })),
    offers: offers && {
      round: Number(offers.round),
      clientSealed: offers.client_seal != null,
      providerSealed: offers.provider_seal != null,
      clientBps: offers.client_bps != null ? Number(offers.client_bps) : null,
      providerBps: offers.provider_bps != null ? Number(offers.provider_bps) : null,
    },
  }
}

/** Splits are compared after dropping zero shares, exactly like the contract. */
export function sameSplit(a: Map<string, number>, b: Map<string, number>) {
  const clean = (m: Map<string, number>) => [...m].filter(([, v]) => v > 0).sort(([x], [y]) => (x < y ? -1 : 1))
  return JSON.stringify(clean(a)) === JSON.stringify(clean(b))
}

/** The split a quorum of votes agrees on, if any. */
export function quorumSplit(reg: Registration, votes: Vote[]): { split: Map<string, number>; votes: number } | null {
  for (const v of votes) {
    const n = votes.filter((w) => sameSplit(w.split, v.split)).length
    if (n >= reg.quorum) return { split: v.split, votes: n }
  }
  return null
}

export type Stage = 'no-terms' | 'awaiting-dispute' | 'disputed' | 'evidence' | 'voting' | 'overdue' | 'closed'

export function stageOf(e: Pick<EscrowView, 'disputed' | 'resolved'>, s: LaudoState, now = Date.now() / 1000): Stage {
  if (!s.registration) return 'no-terms'
  const c = s.case
  if (!c) return e.disputed ? 'disputed' : 'awaiting-dispute'
  if (c.outcome !== 'Open') return 'closed'
  if (now <= c.evidenceDeadline) return 'evidence'
  if (now <= c.voteDeadline) return 'voting'
  return 'overdue'
}

/** The offer seal: sha256(round || bps || salt), big-endian, as the contract computes it. */
export async function offerSeal(round: number, bps: number, salt: Uint8Array): Promise<Uint8Array> {
  const b = new Uint8Array(8 + salt.length)
  const v = new DataView(b.buffer)
  v.setUint32(0, round)
  v.setUint32(4, bps)
  b.set(salt, 8)
  return new Uint8Array(await crypto.subtle.digest('SHA-256', b))
}

/** Close time (unix seconds) of the network's latest ledger. */
export async function ledgerNow(net: Net): Promise<number> {
  const s = server(net)
  const { sequence } = await s.getLatestLedger()
  const r = await s.getLedgers({ startLedger: sequence, pagination: { limit: 1 } } as any)
  return Number(r.ledgers[0]?.ledgerCloseTime ?? Math.floor(Date.now() / 1000))
}

/** Wait until the chain's clock has passed `unixSecs`. Windows are judged on ledger time. */
export async function waitForLedgerTime(net: Net, unixSecs: number, onTick?: (secsLeft: number) => void) {
  for (;;) {
    const now = await ledgerNow(net)
    const left = unixSecs - now
    if (left < 0) return
    onTick?.(left)
    await new Promise((r) => setTimeout(r, Math.min(Math.max(left, 1), 5) * 1000))
  }
}
