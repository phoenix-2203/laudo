import { describe, expect, it } from 'vitest'
import { phaseOf, quorumSplit } from './rules'
import { sampleCase, SAMPLE } from './sample'

const S = SAMPLE
const split = (f: number, c: number) => new Map([[S.freelancer, f], [S.client, c]])

describe('quorumSplit mirrors the contract', () => {
  const base = sampleCase('voting')
  const reg = base.registration
  const withVotes = (...splits: Map<string, number>[]) => ({
    ...base.case,
    votes: splits.map((s, i) => ({ member: S.panel[i], split: s, reason_uri: '', cast_at: 0n })),
  })

  it('needs quorum identical votes', () => {
    expect(quorumSplit(reg, withVotes(split(7000, 3000)))).toBeNull()
    expect(quorumSplit(reg, withVotes(split(7000, 3000), split(5000, 5000)))).toBeNull()
    expect(quorumSplit(reg, withVotes(split(7000, 3000), split(5000, 5000), split(7000, 3000)))?.votes).toBe(2)
  })

  it('treats the same split in a different key order as identical', () => {
    const a = new Map([[S.freelancer, 7000], [S.client, 3000]])
    const b = new Map([[S.client, 3000], [S.freelancer, 7000]])
    expect(quorumSplit(reg, withVotes(a, b))?.split.get(S.freelancer)).toBe(7000)
  })
})

describe('phaseOf', () => {
  const d = sampleCase('voting')
  const c = d.case
  it('walks evidence, voting, overdue, decided', () => {
    expect(phaseOf(d, Number(c.opened_at) + 1)).toBe('evidence')
    expect(phaseOf(d, Number(c.evidence_deadline) + 1)).toBe('voting')
    expect(phaseOf(d, Number(c.vote_deadline) + 1)).toBe('overdue')
    expect(phaseOf(sampleCase('awarded'))).toBe('decided')
  })
  it('knows when there are no terms or no case', () => {
    expect(phaseOf({ ...d, registration: null })).toBe('no-terms')
    expect(phaseOf({ ...d, case: null })).toBe('disputed')
    expect(phaseOf({ ...d, case: null, escrow: { ...d.escrow, disputed: false } })).toBe('no-dispute')
  })
})
