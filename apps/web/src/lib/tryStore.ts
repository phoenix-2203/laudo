// Keeps a Try it live run through a reload or a visit to another page.
// The run (with the bots' throwaway testnet keys) stays in this browser, in localStorage, so it
// follows you into a new tab; it holds testnet keys only.
// A short list of recent escrows stays in this browser, in localStorage, with no keys.
import { Keypair } from '@stellar/stellar-sdk'
import type { Demo } from './demo'

export type Phase = 'ready' | 'setting' | 'choose' | 'offer' | 'panel' | 'silence' | 'done'
export interface SavedRun {
  demo: Demo | null
  phase: Phase
  noDeal: boolean
  filed: boolean
  evidence: string
  /** What was running when the page closed, so it can pick it up again. */
  pending: string
}

const RUN = 'laudo.try.run'
const RECENT = 'laudo.try.recent'
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
const unhex = (h: string) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16))

export function saveRun(r: SavedRun) {
  try {
    const d = r.demo
    localStorage.setItem(RUN, JSON.stringify({
      ...r,
      demo: d && {
        ...d,
        runner: d.runner.secret(),
        client: d.client.secret(),
        panel: d.panel.map((k) => k.secret()),
        judgeSalt: d.judgeSalt ? hex(d.judgeSalt) : undefined,
      },
    }))
  } catch { /* storage blocked: the run lives in memory only */ }
}

export function loadRun(): SavedRun | null {
  try {
    const raw = localStorage.getItem(RUN)
    if (!raw) return null
    const o = JSON.parse(raw)
    const d = o.demo
    return {
      phase: o.phase ?? 'ready',
      noDeal: !!o.noDeal,
      filed: !!o.filed,
      evidence: String(o.evidence ?? ''),
      pending: String(o.pending ?? ''),
      demo: d && {
        ...d,
        runner: Keypair.fromSecret(d.runner),
        client: Keypair.fromSecret(d.client),
        panel: d.panel.map((s: string) => Keypair.fromSecret(s)),
        judgeSalt: d.judgeSalt ? unhex(d.judgeSalt) : undefined,
      },
    }
  } catch {
    return null
  }
}

export function clearRun() {
  try { localStorage.removeItem(RUN) } catch { /* ignore */ }
}

export interface RecentRun { escrow: string; at: string; wallet: string; outcome?: string }

export function recentRuns(): RecentRun[] {
  try {
    const l = JSON.parse(localStorage.getItem(RECENT) ?? '[]')
    return Array.isArray(l) ? l.filter((x) => typeof x?.escrow === 'string').slice(0, 50) : []
  } catch {
    return []
  }
}

export function rememberRun(r: RecentRun) {
  try {
    const l = [r, ...recentRuns().filter((x) => x.escrow !== r.escrow)].slice(0, 50)
    localStorage.setItem(RECENT, JSON.stringify(l))
  } catch { /* ignore */ }
}
