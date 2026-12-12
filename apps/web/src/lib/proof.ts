import run from '../../../../docs/runs/laudo2-testnet-2026-12-12.json'

/** The recorded testnet run (scripts/testnet/laudo2.mjs), one escrow per Trustless Work build. */
export const RUN = run as {
  network: 'testnet'
  startedAt: string
  laudo: string
  runs: Record<string, {
    kind: string
    escrow: string
    txs: Record<string, string>
    windows: { evidence: number; voting: number }
    attacks?: Record<string, string>
    outcome: string
    freelancerGot?: string
    clientGot?: string
    held?: string
    claimed?: string
    leftInEscrow?: string
  }>
}

/** The panel-decided case shown on the home page. */
export const HERO_ESCROW = RUN.runs.SingleMain.escrow

/**
 * Mainnet totals from scripts/scan (December 2026): every Trustless Work escrow
 * that has paid Trustless Work a fee. Totals only.
 */
export const SCAN = {
  asOf: '2026-12-12',
  feePayouts: 2567,
  escrowsWithFees: 904,
  twoPartyEscrows: 164,
  twoPartyUsdc: 52989,
  singleResolver: 164,
  disputes: 10,
}
