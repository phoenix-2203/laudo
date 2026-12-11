import type { Registration } from '@laudo/client'
import type { EscrowView } from './stellar'

export type ResolverKind = 'laudo' | 'key' | 'contract'

export interface Risk {
  /** Who can settle a dispute, in plain words. */
  level: 'single-key' | 'laudo' | 'laudo-no-terms' | 'laudo-bypassable' | 'no-resolver'
  resolvers: { address: string; kind: ResolverKind }[]
  keysThatActAlone: number
}

/**
 * Trustless Work v2 lets ANY one listed dispute resolver settle a dispute
 * alone (core/dispute.rs: contains(resolver) then resolver.require_auth()).
 */
export function assess(e: EscrowView, laudoId: string, reg: Registration | null): Risk {
  const resolvers = e.resolvers.map((address) => ({
    address,
    kind: (address === laudoId ? 'laudo' : address.startsWith('G') ? 'key' : 'contract') as ResolverKind,
  }))
  const keys = resolvers.filter((r) => r.kind !== 'laudo').length
  const hasLaudo = resolvers.some((r) => r.kind === 'laudo')
  const level: Risk['level'] =
    resolvers.length === 0 ? 'no-resolver'
    : hasLaudo && keys > 0 ? 'laudo-bypassable'
    : hasLaudo && reg ? 'laudo'
    : hasLaudo ? 'laudo-no-terms'
    : 'single-key'
  return { level, resolvers, keysThatActAlone: keys }
}
