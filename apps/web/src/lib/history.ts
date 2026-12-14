// Every Laudo case: the keeper's index (all cases since 12 Dec, on the repo's `data` branch),
// plus Laudo's own "opened" events for anything newer, then get_case for any case still open.
// Testnet RPC keeps about 7 days of events, which is why the index exists.
import { scValToNative } from '@stellar/stellar-sdk'
import { API_URL, NETS, type Net } from '../config'
import { getLaudoState, server, type CaseView } from './chain'

export interface CaseRow {
  escrow: string
  milestone: number
  openedAt: number
  c: CaseView | null
}

export const INDEX_URL = 'https://raw.githubusercontent.com/phoenix-2203/laudo/data/cases.json'

interface IndexCase { escrow: string; milestone: number; openedAt: number; voteDeadline?: number; outcome?: string; client?: string; provider?: string; paid?: Record<string, string> }

function fromIndex(x: IndexCase): CaseRow {
  const closed = x.outcome && x.outcome !== 'Open' && x.client
  return {
    escrow: x.escrow, milestone: x.milestone, openedAt: x.openedAt,
    c: closed ? {
      escrow: x.escrow, milestone: x.milestone, client: x.client!, provider: x.provider!, openedAt: x.openedAt,
      evidenceDeadline: 0, voteDeadline: x.voteDeadline ?? 0, outcome: x.outcome as CaseView['outcome'],
      paid: new Map(Object.entries(x.paid ?? {}).map(([a, v]) => [a, BigInt(v)])), held: new Map(),
    } : null,
  }
}

/** The keeper's index of every case: from Laudo's server if it's up (updated every minute), else the data branch. */
async function loadIndex(laudo: string): Promise<CaseRow[]> {
  try {
    const live = API_URL ? await fetch(`${API_URL}/cases`, { signal: AbortSignal.timeout(4000) }).catch(() => null) : null
    const r = live?.ok ? live : await fetch(INDEX_URL, { cache: 'no-cache' })
    if (!r.ok) return []
    const j = await r.json() as { laudo?: string; cases?: IndexCase[] }
    return j.laudo === laudo && Array.isArray(j.cases) ? j.cases.map(fromIndex) : []
  } catch {
    return []
  }
}

export async function listCases(net: Net, onProgress?: (n: number) => void): Promise<{ rows: CaseRow[]; since: number }> {
  const laudo = NETS[net].laudoId
  if (!laudo) return { rows: [], since: 0 }
  const indexed = net === 'testnet' ? await loadIndex(laudo) : []
  const rpc = server(net)
  const health = await rpc.getHealth()
  const start = (health.oldestLedger ?? (await rpc.getLatestLedger()).sequence - 100_000) + 10
  const found = new Map<string, CaseRow>(indexed.map((r) => [`${r.escrow}:${r.milestone}`, r]))
  let since = indexed.length ? Math.min(...indexed.map((r) => r.openedAt)) : 0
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
      if (!found.has(`${escrow}:${milestone}`)) found.set(`${escrow}:${milestone}`, { escrow, milestone, openedAt: Date.parse(ev.ledgerClosedAt) / 1000, c: null })
    }
    onProgress?.(found.size)
    cursor = res.cursor
    const at = cursor ? Number(BigInt(cursor.split('-')[0]) >> 32n) : Infinity
    if (!cursor || at >= res.latestLedger) break
  }
  const rows = [...found.values()].sort((a, b) => b.openedAt - a.openedAt)
  return { rows, since: since || Date.now() / 1000 }
}

/** Fill in the parties and outcome of each case the index doesn't have closed, a few at a time. */
export async function fillCases(net: Net, rows: CaseRow[], onRow: (i: number, c: CaseView | null) => void) {
  const todo = rows.map((r, i) => (r.c ? -1 : i)).filter((i) => i >= 0)
  let next = 0
  const worker = async () => {
    while (next < todo.length) {
      const i = todo[next++]
      const s = await getLaudoState(net, rows[i].escrow, rows[i].milestone).catch(() => null)
      onRow(i, s?.case ?? null)
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker))
}

export const involves = (c: CaseView | null, who: string) =>
  !!c && (c.client === who || c.provider === who || c.paid.has(who))
