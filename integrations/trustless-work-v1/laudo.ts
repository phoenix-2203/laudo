/**
 * Laudo for apps on Trustless Work v1 single-release escrows (Escrow Blocks / TW API).
 *
 * Drop this file into your app. It needs only `@stellar/stellar-sdk` (v14+).
 * Every write takes a `Signer`; build one from Stellar Wallets Kit with `kitSigner`,
 * or from a Keypair with `contract.basicNodeSigner` in scripts.
 *
 * Flow:
 *   1. Create the escrow with `LAUDO_ID` as its dispute resolver (before funding).
 *   2. Terms: `startTerms` (platform) -> `signTerms` (company, researcher; can be on
 *      other devices, pass the JSON) -> `submitTerms` (platform). Once, before funding.
 *   3. Fund and dispute the escrow as usual (Trustless Work).
 *   4. `openCase` (anyone). Then either side can `sealOffer` / `revealOffer`
 *      (overlapping offers pay the midpoint at once), both can `fileEvidence`,
 *      and after the evidence window the panel can `vote`.
 *   5. After the voting window (or once a quorum agrees), anyone can `payOut`.
 */
import { StrKey, contract, rpc } from '@stellar/stellar-sdk'

export const LAUDO_ID = 'CDKT5CMTMHFGSU6XL7C3XFGVBE4BI3ZFARZ6NBH2WR62NEFRQBZWFB64' // testnet, v1-ready
export const RPC_URL = 'https://soroban-testnet.stellar.org'
export const NETWORK_PASSPHRASE = 'Test SDF Network ; September 2015'
export const EXPLORER = 'https://stellar.expert/explorer/testnet'

/** Anything that can sign: Stellar Wallets Kit (see kitSigner) or contract.basicNodeSigner. */
export type Signer = {
  address: string
  signTransaction: contract.ClientOptions['signTransaction']
  signAuthEntry?: contract.ClientOptions['signAuthEntry']
}

/**
 * Wrap Stellar Wallets Kit (v2, static API) as a Signer for `address`.
 * Usage: kitSigner(StellarWalletsKit, address)
 */
export function kitSigner(
  kit: {
    signTransaction: (xdr: string, o: { address: string; networkPassphrase: string }) => Promise<{ signedTxXdr: string; signerAddress?: string }>
    signAuthEntry?: (entry: string, o: { address: string; networkPassphrase: string }) => Promise<{ signedAuthEntry: string; signerAddress?: string }>
  },
  address: string,
): Signer {
  return {
    address,
    signTransaction: (xdr: string) => kit.signTransaction(xdr, { address, networkPassphrase: NETWORK_PASSPHRASE }),
    signAuthEntry: kit.signAuthEntry
      ? (entry: string) => kit.signAuthEntry!(entry, { address, networkPassphrase: NETWORK_PASSPHRASE })
      : undefined,
  } as Signer
}

export type Outcome = 'Open' | 'Settled' | 'PanelDecision' | 'DefaultApplied'
export type Case = {
  outcome: Outcome
  client: string
  provider: string
  openedAt: number
  evidenceDeadline: number
  voteDeadline: number
  paid: Record<string, bigint>
  held: Record<string, bigint>
}

const server = new rpc.Server(RPC_URL)

async function laudo(signer?: Signer, laudoId = LAUDO_ID) {
  return contract.Client.from({
    contractId: laudoId,
    rpcUrl: RPC_URL,
    networkPassphrase: NETWORK_PASSPHRASE,
    ...(signer ? { publicKey: signer.address, signTransaction: signer.signTransaction, signAuthEntry: signer.signAuthEntry } : {}),
  }) as Promise<any>
}

/** Soroban maps must be sorted: accounts (G) before contracts (C), then by raw key bytes. */
function addrKey(a: string) {
  const bytes = a.startsWith('C') ? StrKey.decodeContract(a) : StrKey.decodeEd25519PublicKey(a)
  return `${a.startsWith('C') ? 1 : 0}:${Array.from(bytes, (x) => x.toString(16).padStart(2, '0')).join('')}`
}
/** A split in basis points (10000 = 100%), as Laudo expects it. */
export function split(shares: Record<string, number>): Map<string, number> {
  return new Map(Object.entries(shares).sort(([a], [b]) => (addrKey(a) < addrKey(b) ? -1 : 1)))
}

async function send(t: any): Promise<string> {
  const sent = await t.signAndSend()
  return sent.sendTransactionResponse?.hash ?? sent.getTransactionResponse?.txHash
}

// ---------------------------------------------------------------- terms

export type TermsInput = {
  /** 1 to 9 reviewers; none may be the company, researcher or platform. */
  panel: string[]
  /** Strict majority of the panel, e.g. 2 of 3. */
  quorum: number
  /** Seconds for evidence, then for voting (each 60 s to 90 days). */
  evidenceSecs: number
  voteSecs: number
  /** Paid if nobody settles and the panel doesn't reach quorum, e.g. split({ [company]: 10000 }). */
  defaultSplit: Map<string, number>
}

/**
 * Step 1 (platform wallet, the escrow's `platform`): prepare the terms transaction.
 * Returns JSON to pass to the other signers, and who must still sign.
 * `validForLedgers` is how long other parties have to sign (~5 s per ledger).
 */
export async function startTerms(platform: Signer, escrow: string, terms: TermsInput) {
  const c = await laudo(platform)
  const t = await c.register({
    escrow,
    terms: {
      kind: { tag: 'SingleV1', values: undefined },
      panel: terms.panel,
      quorum: terms.quorum,
      evidence_secs: BigInt(terms.evidenceSecs),
      vote_secs: BigInt(terms.voteSecs),
      default_split: terms.defaultSplit,
    },
  })
  return { json: t.toJSON() as string, mustSign: t.needsNonInvokerSigningBy() as string[] }
}

/** Step 2 (company, then researcher; any device): add your signature. Returns the updated JSON. */
export async function signTerms(json: string, who: Signer, validForLedgers = 1000) {
  const c = await laudo(who)
  const t = c.txFromJSON(json)
  const { sequence } = await server.getLatestLedger()
  await t.signAuthEntries({
    address: who.address,
    signAuthEntry: who.signAuthEntry,
    expiration: sequence + validForLedgers,
  })
  return { json: t.toJSON() as string, mustSign: t.needsNonInvokerSigningBy() as string[] }
}

/** Step 3 (platform wallet): send the fully signed terms. Returns the transaction hash. */
export async function submitTerms(json: string, platform: Signer) {
  const c = await laudo(platform)
  const t = c.txFromJSON(json)
  await t.simulate() // refresh footprint/fees with the collected signatures
  return send(t)
}

// ---------------------------------------------------------------- case

/** Anyone, once Trustless Work shows the escrow in dispute. */
export async function openCase(escrow: string, by: Signer) {
  return send(await (await laudo(by)).open_case({ escrow, milestone: 0 }))
}

/** 32 random bytes; keep it with the offer until you reveal. */
export function newSalt(): Uint8Array {
  return globalThis.crypto.getRandomValues(new Uint8Array(32))
}

/**
 * Company or researcher: seal an offer. `bps` is the researcher's share in basis points
 * (company: the most it will give; researcher: the least it will take). Store `salt`!
 */
export async function sealOffer(escrow: string, party: Signer, bps: number, salt: Uint8Array, round = 0) {
  const c = await laudo(party)
  const seal = (await c.offer_seal({ round, bps, salt })).result
  return send(await c.seal_offer({ escrow, milestone: 0, party: party.address, seal }))
}

/** Reveal after both sealed. If the offers overlap, the midpoint is paid in this transaction. */
export async function revealOffer(escrow: string, party: Signer, bps: number, salt: Uint8Array) {
  return send(await (await laudo(party)).reveal_offer({ escrow, milestone: 0, party: party.address, bps, salt }))
}

/** Company or researcher, during the evidence window: a link (≤200 bytes) and its SHA-256. */
export async function fileEvidence(escrow: string, party: Signer, uri: string, sha256: Uint8Array) {
  return send(await (await laudo(party)).file_evidence({ escrow, milestone: 0, party: party.address, uri, sha256 }))
}

/** Panel member, after the evidence window: a split in basis points and a reason link. */
export async function vote(escrow: string, member: Signer, verdict: Map<string, number>, reasonUri = '') {
  return send(await (await laudo(member)).vote({ escrow, milestone: 0, member: member.address, split: verdict, reason_uri: reasonUri }))
}

/** Anyone: pay the quorum verdict, or the default split after the voting window. */
export async function payOut(escrow: string, by: Signer) {
  return send(await (await laudo(by)).execute({ escrow, milestone: 0 }))
}

const toRecord = (m: any): Record<string, bigint> =>
  m instanceof Map ? Object.fromEntries(m) : Array.isArray(m) ? Object.fromEntries(m) : (m ?? {})

/** Read the case (no wallet needed). Returns null if no case is open for this escrow. */
export async function getCase(escrow: string): Promise<Case | null> {
  const r = (await (await laudo()).get_case({ escrow, milestone: 0 })).result
  if (r?.isErr?.()) return null
  const c = r?.unwrap ? r.unwrap() : r
  return {
    outcome: c.outcome.tag,
    client: c.client,
    provider: c.provider,
    openedAt: Number(c.opened_at),
    evidenceDeadline: Number(c.evidence_deadline),
    voteDeadline: Number(c.vote_deadline),
    paid: toRecord(c.paid),
    held: toRecord(c.held),
  }
}

/** True once Laudo has terms for this escrow. */
export async function hasTerms(escrow: string): Promise<boolean> {
  const r = (await (await laudo()).get_registration({ escrow })).result
  return !(r?.isErr?.())
}
