// Laudo's optional server (deploy/server). Everything here falls back cleanly when it's not set or not up.
import { API_URL } from '../config'
import type { SavedPanel } from './panels'

export interface Health {
  ok: boolean
  relayer: { address: string; balanceXlm: number }
  panels: number
  keeper: { lastRun: string; cases: number } | null
}

let health: Promise<Health | null> | null = null
/** The server's health, checked once per page load (null if there's no server or it's down). */
export function getHealth(): Promise<Health | null> {
  if (!API_URL) return Promise.resolve(null)
  health ??= fetch(`${API_URL}/health`, { signal: AbortSignal.timeout(4000) })
    .then((r) => (r.ok ? (r.json() as Promise<Health>) : null))
    .then((h) => (h?.ok ? h : null))
    .catch(() => null)
  return health
}

/** The relayer's address, if it can pay fees right now. */
export async function relayerAddress(): Promise<string | null> {
  const h = await getHealth()
  return h && h.relayer.balanceXlm > 1 ? h.relayer.address : null
}

class ApiError extends Error {}
async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${API_URL}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new ApiError(j.error ?? `The server answered ${r.status}.`)
  return j as T
}

/** Ask the relayer to pay for one call; the call's authorizations are already signed. */
export const relay = (xdr: string) => call<{ hash: string }>('/relay', { method: 'POST', body: JSON.stringify({ xdr }) })

export interface PublishedPanel extends SavedPanel { id: string; createdAt: string }
export const listPanels = () => call<{ panels: PublishedPanel[] }>('/panels').then((r) => r.panels)
export const publishPanel = (p: SavedPanel) => call<{ id: string; deleteToken: string }>('/panels', { method: 'POST', body: JSON.stringify(p) })
export const unpublishPanel = (id: string, token: string) => call<{ deleted: string }>(`/panels/${id}`, { method: 'DELETE', headers: { 'X-Delete-Token': token } })
export const caseIndex = () => call<{ laudo: string; cases: unknown[] }>('/cases')

// Delete tokens for panels this browser published
const TOKENS = 'laudo.panelTokens'
export function myPanelTokens(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(TOKENS) ?? '{}') } catch { return {} }
}
export function keepPanelToken(id: string, token: string | null) {
  const t = myPanelTokens()
  if (token) t[id] = token
  else delete t[id]
  try { localStorage.setItem(TOKENS, JSON.stringify(t)) } catch { /* ignore */ }
}
