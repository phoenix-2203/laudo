// Live testnet test of the Try it live engine. Runs only with LIVE=1:
//   LIVE=1 npx vitest run src/lib/demo.live.test.ts
import { describe, expect, it } from 'vitest'
import { contract } from '@stellar/stellar-sdk'
import { fundedKeypair, signAsKeypair } from './submit'
import { clientEvidence, execute, panelVotes, revealOffers, sealOffers, setUp, WINDOW_SECS } from './demo'
import { getLaudoState, waitForLedgerTime } from './chain'

const live = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.LIVE === '1'

describe.skipIf(!live)('try it live on testnet', () => {
  it.concurrent('sets up a real escrow, fails one offer round, then a panel decides', async () => {
    const visitor = await fundedKeypair()
    const authorize = (t: contract.AssembledTransaction<unknown>) => signAsKeypair(t, visitor)
    const steps: string[] = []
    const d = await setUp(visitor.publicKey(), authorize, (s) => steps.push(s))
    console.log('escrow', d.escrow, steps.join(' > '))

    // The visitor asks for 95%: above any client limit, so no deal and a new round.
    await sealOffers(d, 9500, authorize)
    const settled = await revealOffers(d, authorize)
    expect(settled).toBe(false)
    let s = await getLaudoState('testnet', d.escrow)
    expect(s.offers?.round).toBe(1)

    await clientEvidence(d)
    await waitForLedgerTime('testnet', s.case!.evidenceDeadline)
    await panelVotes(d, 7000)
    await execute(d)
    s = await getLaudoState('testnet', d.escrow)
    console.log('outcome', s.case?.outcome, Object.fromEntries(s.case!.paid), d.txs)
    expect(s.case?.outcome).toBe('PanelDecision')
    expect(s.evidence.length).toBe(1)
    expect(WINDOW_SECS).toBe(60)
  }, 400_000)

  it.concurrent('settles when the sealed offers overlap', async () => {
    const visitor = await fundedKeypair()
    const authorize = (t: contract.AssembledTransaction<unknown>) => signAsKeypair(t, visitor)
    const d = await setUp(visitor.publicKey(), authorize, () => {})
    // Asking 50% is below every client limit (55 to 80%), so it settles at the midpoint.
    await sealOffers(d, 5000, authorize)
    expect(await revealOffers(d, authorize)).toBe(true)
    const s = await getLaudoState('testnet', d.escrow)
    console.log('settled', d.escrow, d.clientOffer, Object.fromEntries(s.case!.paid))
    expect(s.case?.outcome).toBe('Settled')
    const mid = Math.floor((d.clientOffer + 5000) / 2)
    const paid = s.case!.paid
    const total = [...paid.values()].reduce((a, b) => a + b, 0n)
    expect(Number((paid.get(visitor.publicKey())! * 10_000n) / total)).toBeGreaterThanOrEqual(mid - 1)
  }, 400_000)

  it.concurrent('applies the default split when nobody votes', async () => {
    const visitor = await fundedKeypair()
    const authorize = (t: contract.AssembledTransaction<unknown>) => signAsKeypair(t, visitor)
    const d = await setUp(visitor.publicKey(), authorize, () => {})
    let s = await getLaudoState('testnet', d.escrow)
    await waitForLedgerTime('testnet', s.case!.voteDeadline)
    await execute(d)
    s = await getLaudoState('testnet', d.escrow)
    console.log('default', d.escrow, Object.fromEntries(s.case!.paid))
    expect(s.case?.outcome).toBe('DefaultApplied')
  }, 400_000)
})
