// Saved panels: a platform names a panel and its terms once, then reuses it for every escrow,
// or shares it as a link or a file so another platform can use the same panel.
// Nothing here touches the chain or the contract; the rules mirror Laudo's `register` checks,
// so a saved panel that passes here will pass there (apart from the per-escrow conflict check).
import { StrKey } from '@stellar/stellar-sdk'

export const MAX_PANEL = 9
const MIN_DAYS = 1
const MAX_DAYS = 90

export interface SavedPanel {
  name: string
  members: string[]
  quorum: number
  evidenceDays: number
  voteDays: number
  /** Percent of the money the provider gets if nobody acts. */
  defaultToProvider: number
}

export type PanelProblem =
  | { code: 'name' }
  | { code: 'size' }
  | { code: 'address'; member: string }
  | { code: 'duplicate'; member: string }
  | { code: 'quorum' }
  | { code: 'days' }
  | { code: 'split' }

export const isAccount = (a: string) => StrKey.isValidEd25519PublicKey(a) || StrKey.isValidContract(a)

/** Parse a pasted list: one address per line, or separated by commas or spaces. */
export function parseMembers(text: string): string[] {
  return text.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean)
}

export const majority = (n: number) => Math.floor(n / 2) + 1

export function checkPanel(p: SavedPanel): PanelProblem[] {
  const out: PanelProblem[] = []
  if (!p.name.trim() || p.name.length > 60) out.push({ code: 'name' })
  if (p.members.length === 0 || p.members.length > MAX_PANEL) out.push({ code: 'size' })
  const seen = new Set<string>()
  for (const m of p.members) {
    if (!isAccount(m)) out.push({ code: 'address', member: m })
    else if (seen.has(m)) out.push({ code: 'duplicate', member: m })
    seen.add(m)
  }
  // Laudo requires a strict majority, so two different splits can never both reach quorum.
  if (p.quorum * 2 <= p.members.length || p.quorum > p.members.length) out.push({ code: 'quorum' })
  for (const d of [p.evidenceDays, p.voteDays]) if (!Number.isInteger(d) || d < MIN_DAYS || d > MAX_DAYS) { out.push({ code: 'days' }); break }
  if (!Number.isInteger(p.defaultToProvider) || p.defaultToProvider < 0 || p.defaultToProvider > 100) out.push({ code: 'split' })
  return out
}

/** Panel members who are also on this escrow: Laudo would refuse to register these terms. */
export function conflicts(members: string[], escrow: { admin: string; platform: string; receiver: string | null; approvers: string[]; serviceProviders: string[]; releaseSigners: string[] }, laudoId: string): string[] {
  const taken = new Set([escrow.admin, escrow.platform, escrow.receiver ?? '', ...escrow.approvers, ...escrow.serviceProviders, ...escrow.releaseSigners, laudoId])
  return members.filter((m) => taken.has(m))
}

// --- sharing: a link fragment or a JSON file, same shape

const b64url = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64url = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))

export function toJson(p: SavedPanel) {
  return JSON.stringify({ laudoPanel: 1, ...p }, null, 2)
}

export function fromJson(text: string): SavedPanel | null {
  try {
    const o = JSON.parse(text)
    if (!o || typeof o !== 'object') return null
    const p: SavedPanel = {
      name: String(o.name ?? ''),
      members: Array.isArray(o.members) ? o.members.map(String) : [],
      quorum: Number(o.quorum),
      evidenceDays: Number(o.evidenceDays),
      voteDays: Number(o.voteDays),
      defaultToProvider: Number(o.defaultToProvider),
    }
    return checkPanel(p).length ? null : p
  } catch {
    return null
  }
}

export const encodePanel = (p: SavedPanel) => b64url(JSON.stringify(p))
export function decodePanel(s: string): SavedPanel | null {
  try { return fromJson(unb64url(s)) } catch { return null }
}

// --- this browser's list

const KEY = 'laudo.panels'
export function loadPanels(): SavedPanel[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(raw) ? raw.map((x) => fromJson(JSON.stringify(x))).filter((x): x is SavedPanel => !!x) : []
  } catch {
    return []
  }
}
export function storePanels(list: SavedPanel[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list)) } catch { /* storage may be blocked */ }
}
