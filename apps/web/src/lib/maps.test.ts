import { describe, expect, it } from 'vitest'
import { sortedByAddress, toMap } from './maps'

// Key order as the Laudo contract returned it on testnet (docs/testnet-run.md).
const FIRST = 'GB2CIZ2OAMH45FHLT34EFJZZS52LYRK3BVEFQYWV72QDOYOVAH7YFKEQ'
const SECOND = 'GDRNADMH2JZ5BBGVS7J36EAFVRHIAK2TTLKJDCSJD7S5ZGOTBO7EBYMY'
const CONTRACT = 'CDGWGJGBXSMWKO3KBWKAAFDYZNKV2B7YNR3BISIKHNMEH6R5YWXCKWR3'

describe('maps', () => {
  it('reads the bindings pair arrays', () => {
    expect(toMap([[FIRST, 3n], [SECOND, 7n]]).get(SECOND)).toBe(7n)
    expect(toMap(undefined).size).toBe(0)
  })
  it('sorts keys the way the host does', () => {
    const m = sortedByAddress(new Map([[CONTRACT, 1], [SECOND, 2], [FIRST, 3]]))
    expect([...m.keys()]).toEqual([FIRST, SECOND, CONTRACT])
  })
})
