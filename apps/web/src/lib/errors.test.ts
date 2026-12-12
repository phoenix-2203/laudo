import { describe, expect, it } from 'vitest'
import { errorName, explain } from './errors'

describe('errors', () => {
  it('maps contract codes to names', () => {
    expect(errorName('HostError: Error(Contract, #17)')).toBe('VotingNotOpen')
    expect(errorName('Error(Contract, #32)')).toBe('OfferAlreadyRevealed')
    expect(errorName('Error(Contract, #28)')).toBe('OfferDoesNotMatchSeal')
  })
  it('explains in plain words', () => {
    expect(explain(new Error('Error(Contract, #31)'))).toMatch(/trustline/)
    expect(explain(new Error('HostError: Error(Auth, InvalidAction)'))).toMatch(/signature/)
  })
})
