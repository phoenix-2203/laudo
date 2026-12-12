import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Case as LaudoCase, Registration } from '@laudo/client'
import { config } from '../config'
import { sampleCase } from './sample'
import { phaseOf, quorumSplit, type Phase } from './rules'
import { getEscrow, getLaudoState, tokenBalance, tokenSymbol, type EscrowView } from './stellar'

export interface CaseData {
  escrow: EscrowView
  balance: bigint
  symbol: string
  registration: Registration | null
  case: LaudoCase | null
  sample: boolean
}

export function useRoles(d: CaseData | null, me = '') {
  return useMemo(() => {
    const names = new Map<string, string>()
    if (!d) return names
    const e = d.escrow
    e.approvers.forEach((a, i) => names.set(a, e.approvers.length > 1 ? `Client ${i + 1}` : 'Client'))
    e.serviceProviders.forEach((a, i) => names.set(a, e.serviceProviders.length > 1 ? `Provider ${i + 1}` : 'Provider'))
    if (!names.has(e.receiver)) names.set(e.receiver, 'Receiver')
    d.registration?.terms.panel.forEach((a, i) => names.set(a, `Panel member ${i + 1}`))
    if (me && names.has(me)) names.set(me, `${names.get(me)} (you)`)
    return names
  }, [d, me])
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

export { phaseOf, quorumSplit, type Phase }
