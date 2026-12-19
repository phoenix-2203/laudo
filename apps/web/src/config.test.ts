import { describe, expect, it } from 'vitest'
import { TW_API_TESTNET_WASM, TW_BUILDS, TW_V1_WASM, isKnownBuild } from './config'

describe('isKnownBuild', () => {
  it('accepts every Trustless Work build Laudo knows, v1 included', () => {
    for (const w of Object.keys(TW_BUILDS)) expect(isKnownBuild(w)).toBe(true)
    expect(isKnownBuild(TW_V1_WASM)).toBe(true)
    expect(isKnownBuild(TW_API_TESTNET_WASM)).toBe(true)
  })
  it('flags anything else, and a contract whose code could not be read', () => {
    expect(isKnownBuild('00'.repeat(32))).toBe(false)
    expect(isKnownBuild(null)).toBe(false)
    expect(isKnownBuild('')).toBe(false)
  })
})
