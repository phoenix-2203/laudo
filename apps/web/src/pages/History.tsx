import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { isContractId, type CaseView } from '../lib/chain'
import { amount, when } from '../lib/format'
import { fillCases, involves, listCases, type CaseRow } from '../lib/history'
import { useT } from '../lib/i18n'
import { recentRuns } from '../lib/tryStore'
import { useWallet } from '../lib/useWallet'
import { StrKey } from '@stellar/stellar-sdk'

const PAGE = 25

/** Every case on Laudo the network still remembers, and the ones run in this browser. */
export function HistoryPage() {
  const { lang } = useT()
  const es = lang === 'es'
  const w = useWallet()
  const [rows, setRows] = useState<CaseRow[] | null>(null)
  const [since, setSince] = useState(0)
  const [seen, setSeen] = useState(0)
  const [error, setError] = useState('')
  const [who, setWho] = useState('')
  const [shown, setShown] = useState(PAGE)
  const mine = useMemo(recentRuns, [])

  useEffect(() => {
    let live = true
    listCases('testnet', (n) => live && setSeen(n))
      .then(async ({ rows, since }) => {
        if (!live) return
        setSince(since)
        setRows(rows)
        // Cases run here that fell out of the network's event history still get a row.
        const known = new Set(rows.map((r) => r.escrow))
        const extra = mine.filter((m) => !known.has(m.escrow)).map((m) => ({ escrow: m.escrow, milestone: 0, openedAt: Date.parse(m.at) / 1000, c: null }))
        const all = [...rows, ...extra]
        setRows(all)
        await fillCases('testnet', all, (i, c) => live && setRows((prev) => {
          if (!prev) return prev
          const next = prev.slice()
          next[i] = { ...next[i], c }
          return next
        }))
      })
      .catch((e) => live && setError(String((e as Error)?.message ?? e)))
    return () => { live = false }
  }, [mine])

  const valid = StrKey.isValidEd25519PublicKey(who.trim()) || isContractId(who.trim())
  const mineSet = new Set(mine.map((m) => m.escrow))
  const listMine = rows?.filter((r) => mineSet.has(r.escrow)) ?? []
  const listAll = rows?.filter((r) => !valid || involves(r.c, who.trim())) ?? []

  return (
    <div className="wrap" style={{ padding: '56px 24px 80px' }}>
      <h1>{es ? 'Historial' : 'History'}</h1>
      <p className="lede" style={{ margin: '16px 0 32px' }}>
        {es
          ? 'Cada disputa que Laudo ha llevado en testnet, leída de la cadena: cuándo empezó, cómo terminó y quién recibió qué. Abre cualquiera para ver su caso y su laudo.'
          : 'Every dispute Laudo has handled on testnet, read from the chain: when it began, how it ended and who got what. Open any one to see its case and its award.'}
      </p>

      {mine.length > 0 && (
        <section style={{ marginBottom: 48 }}>
          <h2 style={{ marginBottom: 16 }}>{es ? 'Tus casos en este navegador' : 'Your cases in this browser'}</h2>
          <Table rows={listMine.length ? listMine : null} es={es} empty={es ? 'Cargando…' : 'Loading…'} />
        </section>
      )}

      <section>
        <div className="spread" style={{ alignItems: 'end', gap: 16, flexWrap: 'wrap', marginBottom: 16 }}>
          <div>
            <h2>{es ? 'Todos los casos' : 'All cases'}</h2>
            {since > 0 && <p className="small muted" style={{ marginTop: 6 }}>{es ? 'Desde el ' : 'Since '}{new Date(since * 1000).toLocaleDateString(es ? 'es-CL' : 'en-GB', { day: 'numeric', month: 'long' })}{es ? `, el primer caso de esta versión de Laudo. Los casos cerrados vienen del ` : `, the first case on this version of Laudo. Closed cases come from the keeper’s `}<a href="https://github.com/phoenix-2203/laudo/blob/data/cases.json" target="_blank" rel="noreferrer">{es ? 'índice' : 'index'}</a>{es ? '; los abiertos se leen de la cadena ahora.' : '; open ones are read from the chain now.'}</p>}
          </div>
          <label className="small" style={{ minWidth: 320 }}>
            {es ? 'Solo los de una billetera' : 'Only one wallet’s cases'}
            <div className="row" style={{ gap: 8 }}>
              <input className="mono small" value={who} placeholder="G… / C…" spellCheck={false} onChange={(e) => { setWho(e.target.value); setShown(PAGE) }} />
              {w.address && <button type="button" className="btn ghost small" onClick={() => setWho(w.address)}>{es ? 'La mía' : 'Mine'}</button>}
            </div>
          </label>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        {!rows && !error && <p className="muted"><span className="spin" /> {es ? `Leyendo eventos de Laudo… ${seen} casos` : `Reading Laudo’s events… ${seen} cases`}</p>}
        {rows && <Table rows={listAll.slice(0, shown)} es={es} empty={valid ? (es ? 'Esta billetera no tiene casos.' : 'No cases for this wallet.') : (es ? 'Aún no hay casos.' : 'No cases yet.')} />}
        {rows && listAll.length > shown && (
          <button type="button" className="btn ghost small" style={{ marginTop: 16 }} onClick={() => setShown((n) => n + PAGE)}>
            {es ? `Mostrar más (${listAll.length - shown})` : `Show more (${listAll.length - shown})`}
          </button>
        )}
        <p className="small muted" style={{ marginTop: 24 }}>
          {es
            ? 'Cualquier caso se abre también con la dirección de su escrow en '
            : 'Any case also opens from its escrow address in '}
          <Link to="/check">{es ? 'Revisar un escrow' : 'Check an escrow'}</Link>
          {es ? ', y las corridas registradas están en ' : ', and the recorded runs are on the '}
          <Link to="/proof">{es ? 'Pruebas' : 'Proof page'}</Link>.
        </p>
      </section>
    </div>
  )
}

function outcomeLabel(c: CaseView | null, es: boolean) {
  if (!c) return <span className="muted"><span className="spin" /></span>
  const now = Date.now() / 1000
  switch (c.outcome) {
    case 'Settled': return es ? 'Acuerdo entre las partes' : 'Settled between them'
    case 'PanelDecision': return es ? 'Decidió el panel' : 'Panel decided'
    case 'DefaultApplied': return es ? 'Reparto por defecto' : 'Default split paid'
    default: return now < c.voteDeadline
      ? <span className="tag">{es ? 'Abierto' : 'Open'}</span>
      : <span className="tag lav">{es ? 'Listo para cerrar' : 'Ready to close'}</span>
  }
}

function Table({ rows, es, empty }: { rows: CaseRow[] | null; es: boolean; empty: string }) {
  if (!rows || rows.length === 0) return <p className="muted">{empty}</p>
  return (
    <div style={{ overflowX: 'auto' }}>
      <table>
        <thead>
          <tr>
            <th>{es ? 'Abierto' : 'Opened'}</th>
            <th>Escrow</th>
            <th>{es ? 'Resultado' : 'Outcome'}</th>
            <th style={{ textAlign: 'right' }}>{es ? 'Cliente / Freelancer' : 'Client / Freelancer'}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const c = r.c
            const closed = c && c.outcome !== 'Open'
            const paid = (a?: string) => (c && a ? amount(c.paid.get(a) ?? 0n) : '')
            return (
              <tr key={`${r.escrow}:${r.milestone}`}>
                <td className="small">{when(r.openedAt)}</td>
                <td><Link className="mono" to={`/case/testnet/${r.escrow}${r.milestone ? `/${r.milestone}` : ''}`}>{r.escrow.slice(0, 6)}…{r.escrow.slice(-4)}</Link>{r.milestone ? <span className="muted small"> #{r.milestone + 1}</span> : null}</td>
                <td>{outcomeLabel(c, es)}</td>
                <td className="small" style={{ textAlign: 'right' }}>{closed ? `${paid(c!.client)} / ${paid(c!.provider)} XLM` : '—'}</td>
                <td className="small" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <Link to={`/case/testnet/${r.escrow}`}>{es ? 'Caso' : 'Case'}</Link>
                  {closed && <> · <Link to={`/award/testnet/${r.escrow}`}>{es ? 'Laudo' : 'Award'}</Link></>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
