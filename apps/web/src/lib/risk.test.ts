import { describe, expect, it } from 'vitest'
import { assess } from './risk'
import { SAMPLE, sampleCase, sampleRiskyEscrow } from './sample'

describe('assess', () => {
  it('flags every plain key as able to act alone', () => {
    const r = assess(sampleRiskyEscrow(), SAMPLE.laudo, null)
    expect(r.level).toBe('single-key')
    expect(r.keysThatActAlone).toBe(3)
  })
  it('passes an escrow whose only resolver is Laudo with terms', () => {
    const s = sampleCase('voting')
    expect(assess(s.escrow, SAMPLE.laudo, s.registration).level).toBe('laudo')
  })
  it('warns when Laudo has no terms yet', () => {
    expect(assess(sampleCase('voting').escrow, SAMPLE.laudo, null).level).toBe('laudo-no-terms')
  })
  it('warns when another key sits beside Laudo', () => {
    const s = sampleCase('voting')
    const e = { ...s.escrow, resolvers: [SAMPLE.laudo, SAMPLE.resolvers[0]] }
    const r = assess(e, SAMPLE.laudo, s.registration)
    expect(r.level).toBe('laudo-bypassable')
    expect(r.keysThatActAlone).toBe(1)
  })
})
