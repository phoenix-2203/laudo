import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Case as LaudoCase, Registration } from '@laudo/client'
import { config } from '../config'
import { sampleCase } from './sample'
import { getEscrow, getLaudoState, tokenBalance, tokenSymbol, type EscrowView } from './stellar'

export interface CaseData {
  escrow: EscrowView
  balance: bigint
  symbol: string
  registration: Registration | null
  case: LaudoCase | null
  sample: boolean
}

export type Phase = 'no-terms' | 'no-dispute' | 'disputed' | 'evidence' | 'voting' | 'overdue' | 'decided'

export function phaseOf(d: CaseData, now = Date.now() / 1000): Phase {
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

export function useRoles(d: CaseData | null) {
  return useMemo(() => {
    const names = new Map<string, string>()
    if (!d) return names
    const e = d.escrow
    e.approvers.forEach((a, i) => names.set(a, e.approvers.length > 1 ? `Client ${i + 1}` : 'Client'))
    e.serviceProviders.forEach((a, i) => names.set(a, e.serviceProviders.length > 1 ? `Provider ${i + 1}` : 'Provider'))
    if (!names.has(e.receiver)) names.set(e.receiver, 'Receiver')
    d.registration?.terms.panel.forEach((a, i) => names.set(a, `Panel member ${i + 1}`))
    return names
  }, [d])
}

export function useCase(escrowId: string, sampleState: 'voting' | 'awarded') {
  const [d, setD] = useState<CaseData | null>(null)
  const [err, setErr] = useState('')
  const load = useCallback(async () => {
    setErr('')
    if (escrowId === 'sample') {
      const s = sampleCase(sampleState)
      setD({ ...s, symbol: 'USDC', sample: true })
      return
    }
    try {
      const escrow = await getEscrow(escrowId)
      const [balance, symbol, st] = await Promise.all([
        tokenBalance(escrow.token, escrow.id), tokenSymbol(escrow.token), getLaudoState(escrow.id),
      ])
      setD({ escrow, balance, symbol, registration: st.registration, case: st.case, sample: false })
    } catch (e) {
      setErr(`Couldn't load this escrow on ${config.network}: ${(e as Error).message.slice(0, 160)}`)
    }
  }, [escrowId, sampleState])
  useEffect(() => { load() }, [load])
  return { d, err, reload: load }
}

