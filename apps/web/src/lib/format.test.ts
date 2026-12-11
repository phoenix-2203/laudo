import { describe, expect, it } from 'vitest'
import { amount, pct, short } from './format'

describe('format', () => {
  it('formats 7-decimal amounts', () => {
    expect(amount(1_000_0000000n)).toBe('1,000')
    expect(amount(697_9000000n)).toBe('697.9')
    expect(amount(1n)).toBe('0') // below 2 shown decimals
  })
  it('formats basis points and addresses', () => {
    expect(pct(7000)).toBe('70%')
    expect(pct(3350)).toBe('33.5%')
    expect(short('GABCDEFGHIJKLMNOPQRSTUVWXYZ', 4)).toBe('GABC…WXYZ')
  })
})
