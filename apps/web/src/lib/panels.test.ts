import { describe, expect, it } from 'vitest'
import { Keypair } from '@stellar/stellar-sdk'
import { checkPanel, conflicts, decodePanel, encodePanel, fromJson, parseMembers, toJson, type SavedPanel } from './panels'

const keys = Array.from({ length: 4 }, () => Keypair.random().publicKey())
const good: SavedPanel = { name: 'Design disputes', members: keys.slice(0, 3), quorum: 2, evidenceDays: 3, voteDays: 7, defaultToProvider: 50 }

describe('saved panels', () => {
  it('accepts a panel Laudo would accept', () => expect(checkPanel(good)).toEqual([]))
  it('needs a strict majority quorum, like the contract', () => {
    expect(checkPanel({ ...good, members: keys, quorum: 2 }).map((p) => p.code)).toContain('quorum')
    expect(checkPanel({ ...good, members: keys, quorum: 3 })).toEqual([])
    expect(checkPanel({ ...good, quorum: 4 }).map((p) => p.code)).toContain('quorum')
  })
  it('rejects bad and repeated addresses', () => {
    const codes = checkPanel({ ...good, members: [keys[0], keys[0], 'GABC'] , quorum: 2 }).map((p) => p.code)
    expect(codes).toContain('duplicate')
    expect(codes).toContain('address')
  })
  it('keeps windows inside 1 to 90 days', () => expect(checkPanel({ ...good, voteDays: 91 }).map((p) => p.code)).toContain('days'))
  it('parses a pasted list', () => expect(parseMembers(`${keys[0]}\n${keys[1]}, ${keys[2]}`)).toEqual(keys.slice(0, 3)))
  it('round-trips through a link and a file', () => {
    expect(decodePanel(encodePanel(good))).toEqual(good)
    expect(fromJson(toJson(good))).toEqual(good)
    expect(decodePanel('not-a-panel')).toBeNull()
  })
  it('finds members who are already on the escrow', () => {
    const esc = { admin: keys[3], platform: keys[3], receiver: keys[1], approvers: [], serviceProviders: [], releaseSigners: [] }
    expect(conflicts(good.members, esc, 'CLAUDO')).toEqual([keys[1]])
  })
})
