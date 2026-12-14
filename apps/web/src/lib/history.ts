// Every Laudo case the network still remembers, read from Laudo's own events:
// "opened" says when a case began, then get_case gives its parties and outcome.
// Testnet RPC keeps about 7 days of events; older cases stay readable by escrow address.
import { scValToNative } from '@stellar/stellar-sdk'
import { NETS, type Net } from '../config'
import { getLaudoState, server, type CaseView } from './chain'

export interface CaseRow {
  escrow: string
  milestone: number
  openedAt: number
  c: CaseView | null
}

export async function listCases(net: Net, onProgress?: (n: number) => void): Promise<{ rows: CaseRow[]; since: number }> {
  const laudo = NETS[net].laudoId
  if (!laudo) return { rows: [], since: 0 }
  const rpc = server(net)
  const health = await rpc.getHealth()
  const start = (health.oldestLedger ?? (await rpc.getLatestLedger()).sequence - 100_000) + 10
  const found = new Map<string, CaseRow>()
  let since = 0
  let cursor: string | undefined
  for (let page = 0; page < 300; page++) {
    const req = { filters: [{ type: 'contract' as const, contractIds: [laudo] }], limit: 200 }
    const res = await rpc.getEvents(cursor ? { ...req, cursor } : { ...req, startLedger: start })
    for (const ev of res.events) {
      if (!since) since = Date.parse(ev.ledgerClosedAt) / 1000
      const topic = ev.topic.map((t) => { try { return scValToNative(t) } catch { return null } })
      if (topic[0] !== 'laudo' || topic[1] !== 'opened') continue
      const v = scValToNative(ev.value) as { milestone: number }
      const escrow = String(topic[2])
      const milestone = Number(v.milestone)
      found.set(`${escrow}:${milestone}`, { escrow, milestone, openedAt: Date.parse(ev.ledgerClosedAt) / 1000, c: null })
    }
    onProgress?.(found.size)
    cursor = res.cursor
    const at = cursor ? Number(BigInt(cursor.split('-')[0]) >> 32n) : Infinity
    if (!cursor || at >= res.latestLedger) break
  }
  const rows = [...found.values()].sort((a, b) => b.openedAt - a.openedAt)
  return { rows, since: since || Date.now() / 1000 }
}

/** Fill in each case's parties and outcome, a few at a time. */
export async function fillCases(net: Net, rows: CaseRow[], onRow: (i: number, c: CaseView | null) => void) {
  let next = 0
  const worker = async () => {
    while (next < rows.length) {
      const i = next++
      const s = await getLaudoState(net, rows[i].escrow, rows[i].milestone).catch(() => null)
      onRow(i, s?.case ?? null)
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker))
}

export const involves = (c: CaseView | null, who: string) =>
  !!c && (c.client === who || c.provider === who || c.paid.has(who))
