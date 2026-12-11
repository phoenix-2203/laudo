import type { Case as LaudoCase, Registration } from '@laudo/client'
import type { EscrowView } from './stellar'

/** Pure case rules, kept free of React and network code so they can be unit tested. */
export interface CaseLike {
  escrow: Pick<EscrowView, 'disputed' | 'resolved'>
  registration: Registration | null
  case: LaudoCase | null
}

export type Phase = 'no-terms' | 'no-dispute' | 'disputed' | 'evidence' | 'voting' | 'overdue' | 'decided'

export function phaseOf(d: CaseLike, now = Date.now() / 1000): Phase {
  if (!d.registration) return 'no-terms'
  const c = d.case
  if (!c) return d.escrow.disputed && !d.escrow.resolved ? 'disputed' : 'no-dispute'
  if (c.outcome.tag !== 'Open') return 'decided'
  if (now <= Number(c.evidence_deadline)) return 'evidence'
  if (now <= Number(c.vote_deadline)) return 'voting'
  return 'overdue'
}

const splitKey = (m: Map<string, number>) => [...m.entries()].sort().map(([a, b]) => `${a}:${b}`).join('|')

/** The split backed by a quorum of identical votes, if any. Mirrors the contract. */
export function quorumSplit(reg: Registration, c: LaudoCase): { split: Map<string, number>; votes: number } | null {
  const counts = new Map<string, { split: Map<string, number>; n: number }>()
  for (const v of c.votes) {
    const k = splitKey(v.split)
    const cur = counts.get(k) ?? { split: v.split, n: 0 }
    cur.n++
    counts.set(k, cur)
  }
  for (const { split, n } of counts.values()) if (n >= reg.terms.quorum) return { split, votes: n }
  return null
}

