import { describe, expect, it, beforeEach } from 'vitest'
import { Keypair } from '@stellar/stellar-sdk'
import { clearRun, loadRun, recentRuns, rememberRun, saveRun } from './tryStore'

const mem = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}

describe('Try it live keeps its run', () => {
  beforeEach(() => {
    Object.assign(globalThis, { sessionStorage: mem(), localStorage: mem() })
  })
  it('restores the run, keys and salt included', () => {
    const runner = Keypair.random(), client = Keypair.random(), panel = [Keypair.random(), Keypair.random(), Keypair.random()]
    const demo = { escrow: 'CESCROW', judge: 'GJUDGE', runner, client, platform: 'GPLAT', panel, txs: { open: 'abc' }, clientOffer: 6000, judgeSalt: new Uint8Array([1, 2, 255]), judgeBps: 7000, round: 1 }
    saveRun({ demo, phase: 'panel', noDeal: true, filed: false, evidence: 'https://x', pending: 'votes' })
    const r = loadRun()!
    expect(r.phase).toBe('panel')
    expect(r.pending).toBe('votes')
    expect(r.demo!.runner.secret()).toBe(runner.secret())
    expect(r.demo!.panel.map((k) => k.publicKey())).toEqual(panel.map((k) => k.publicKey()))
    expect(Array.from(r.demo!.judgeSalt!)).toEqual([1, 2, 255])
    expect(r.demo!.txs).toEqual({ open: 'abc' })
    clearRun()
    expect(loadRun()).toBeNull()
  })
  it('lists recent escrows, newest first, without repeats', () => {
    rememberRun({ escrow: 'C1', at: 'a', wallet: 'G' })
    rememberRun({ escrow: 'C2', at: 'b', wallet: 'G' })
    rememberRun({ escrow: 'C1', at: 'c', wallet: 'G', outcome: 'Settled' })
    expect(recentRuns().map((r) => r.escrow)).toEqual(['C1', 'C2'])
    expect(recentRuns()[0].outcome).toBe('Settled')
  })
})
