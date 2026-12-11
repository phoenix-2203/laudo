import { Buffer } from 'buffer'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import type { Case as LaudoCase, Registration } from '@laudo/client'
import { Address } from '../components/Address'
import { Seal } from '../components/Seal'
import { config } from '../config'
import { amount, pct, until, when } from '../lib/format'
import { sampleCase } from '../lib/sample'
import { getEscrow, getLaudoState, tokenBalance, tokenSymbol, type EscrowView } from '../lib/stellar'

export interface CaseData {
  escrow: EscrowView
  balance: bigint
  symbol: string
  registration: Registration | null
  case: LaudoCase | null
  sample: boolean
}

export type Phase = 'no-terms' | 'no-dispute' | 'disputed' | 'evidence' | 'voting' | 'overdue' | 'decided'

export function phaseOf(d: CaseData, now = Date.now() / 1000): Phase {
  if (!d.registration) return 'no-terms'
  const c = d.case
  if (!c) return d.escrow.disputed && !d.escrow.resolved ? 'disputed' : 'no-dispute'
  if (c.outcome.tag !== 'Open') return 'decided'
  if (now <= Number(c.evidence_deadline)) return 'evidence'
  if (now <= Number(c.vote_deadline)) return 'voting'
  return 'overdue'
}

const splitKey = (m: Map<string, number>) => [...m.entries()].sort().map(([a, b]) => `${a}:${b}`).join('|')

/** The split backed by a quorum of identical votes, if any. Mirrors the contract. */
export function quorumSplit(reg: Registration, c: LaudoCase): { split: Map<string, number>; votes: number } | null {
  const counts = new Map<string, { split: Map<string, number>; n: number }>()
  for (const v of c.votes) {
    const k = splitKey(v.split)
    const cur = counts.get(k) ?? { split: v.split, n: 0 }
    cur.n++
    counts.set(k, cur)
  }
  for (const { split, n } of counts.values()) if (n >= reg.terms.quorum) return { split, votes: n }
  return null
}

export function useRoles(d: CaseData | null) {
  return useMemo(() => {
    const names = new Map<string, string>()
    if (!d) return names
    const e = d.escrow
    e.approvers.forEach((a, i) => names.set(a, e.approvers.length > 1 ? `Client ${i + 1}` : 'Client'))
    e.serviceProviders.forEach((a, i) => names.set(a, e.serviceProviders.length > 1 ? `Provider ${i + 1}` : 'Provider'))
    if (!names.has(e.receiver)) names.set(e.receiver, 'Receiver')
    d.registration?.terms.panel.forEach((a, i) => names.set(a, `Panel member ${i + 1}`))
    return names
  }, [d])
}

function SplitLine({ split, names }: { split: Map<string, number>; names: Map<string, string> }) {
  const parts = [...split.entries()].filter(([, b]) => b > 0).sort((a, b) => b[1] - a[1])
  return (
    <>
      <div>{parts.map(([a, b]) => `${names.get(a) ?? 'Party'} ${pct(b)}`).join(', ') || 'Nothing'}</div>
      <div className="split" aria-hidden="true">
        {parts.map(([a, b]) => <span key={a} style={{ width: `${b / 100}%` }} />)}
      </div>
    </>
  )
}

function Ribbon({ c, reg }: { c: LaudoCase; reg: Registration }) {
  const ev = Number(reg.terms.evidence_secs)
  const vo = Number(reg.terms.vote_secs)
  const tail = (ev + vo) * 0.25
  const total = ev + vo + tail
  const now = Date.now() / 1000
  const pos = Math.min(1, Math.max(0, (now - Number(c.opened_at)) / total))
  const cols = `${ev}fr ${vo}fr ${tail}fr`
  return (
    <div className="ribbon" style={{ ['--cols' as string]: cols }}>
      {c.outcome.tag === 'Open' && <div className="now" style={{ left: `${pos * 100}%` }} />}
      <div className="track"><span className="ev" /><span className="vo" /><span className="df" /></div>
      <div className="labels">
        <span><b>Evidence</b>until {when(c.evidence_deadline)}</span>
        <span><b>Voting</b>until {when(c.vote_deadline)}</span>
        <span><b>Default</b>if no quorum</span>
      </div>
    </div>
  )
}

export function CaseFile({ d, names, side }: { d: CaseData; names: Map<string, string>; side?: ReactNode }) {
  const { escrow: e, registration: reg, case: c } = d
  const phase = phaseOf(d)
  const q = reg && c ? quorumSplit(reg, c) : null
  const decided = c && c.outcome.tag !== 'Open'

  return (
    <div className="case">
      <article className="paper">
        {d.sample && <p className="quiet" style={{ fontSize: 'var(--t-xs)', marginTop: 0 }}>Sample data, not read from the network.</p>}
        <header className="case-head">
          <p className="quiet" style={{ margin: 0 }}>Case file</p>
          <h1 className="title">{e.title || 'Untitled escrow'}</h1>
          <dl className="facts">
            <dt>Escrow</dt><dd><Address a={e.id} />, Trustless Work {e.version}</dd>
            <dt>Held now</dt><dd>{amount(d.balance)} {d.symbol} of {amount(e.amount)}</dd>
            {e.approvers.map((a) => (<FactRow key={a} label={names.get(a)!} a={a} />))}
            {e.serviceProviders.map((a) => (<FactRow key={a} label={names.get(a)!} a={a} />))}
            <dt>Escrow admin</dt><dd><Address a={e.admin} /></dd>
          </dl>
          {(c?.reason || e.reason) && <blockquote className="reason">“{c?.reason || e.reason}”</blockquote>}
        </header>

        {!reg && (
          <>
            <h2>No terms yet</h2>
            <p>
              Laudo has no terms for this escrow, so it cannot settle a dispute on it. The escrow admin should{' '}
              <Link to={`/terms?escrow=${e.id}`}>set terms</Link> before anyone funds it.
            </p>
          </>
        )}

        {reg && c && (
          <>
            <h2>Timeline</h2>
            <Ribbon c={c} reg={reg} />
            <p className="quiet" style={{ fontSize: 'var(--t-sm)' }}>
              {phase === 'evidence' && `Both sides can file evidence until ${when(c.evidence_deadline)} (${until(c.evidence_deadline)}).`}
              {phase === 'voting' && `The panel is voting until ${when(c.vote_deadline)} (${until(c.vote_deadline)}).`}
              {phase === 'overdue' && `Voting closed ${until(c.vote_deadline)}. ${q ? 'A quorum was reached.' : 'No quorum, so the default split applies.'} Anyone can now settle the case.`}
              {phase === 'decided' && `Case opened ${when(c.opened_at)} and settled.`}
            </p>
          </>
        )}

        {reg && (
          <>
            <h2>Terms</h2>
            <p className="quiet" style={{ marginTop: 0, fontSize: 'var(--t-sm)' }}>Set {when(reg.registered_at)}. They cannot be changed.</p>
            <dl className="facts">
              <dt>Panel</dt>
              <dd>{reg.terms.panel.map((a, i) => (<span key={a}>{i > 0 && ', '}<Address a={a} label={`member ${i + 1}`} /></span>))}</dd>
              <dt>Decision</dt><dd>{reg.terms.quorum} matching votes of {reg.terms.panel.length}</dd>
              <dt>Evidence window</dt><dd>{duration(reg.terms.evidence_secs)} from the case opening</dd>
              <dt>Voting window</dt><dd>{duration(reg.terms.vote_secs)} after evidence closes</dd>
              <dt>If the panel is silent</dt><dd><SplitLine split={reg.terms.default_split} names={names} /></dd>
            </dl>
          </>
        )}

        {reg && !c && (
          <>
            <h2>No open case</h2>
            <p className="empty">
              {phase === 'disputed'
                ? 'A dispute was raised on Trustless Work. Anyone can open the case to start the evidence window.'
                : 'Nobody has disputed this escrow.'}
            </p>
          </>
        )}

        {c && (
          <>
            <h2>Evidence</h2>
            {c.evidence.length === 0 ? <p className="empty">Nothing filed yet.</p> : (
              <ol className="docket">
                {c.evidence.map((ev, i) => (
                  <li key={i}>
                    <span className="when">{when(ev.filed_at)}</span>
                    <span>
                      <b>{names.get(ev.party) ?? 'Party'}</b> filed{' '}
                      {/^https?:\/\//.test(ev.uri) ? <a href={ev.uri} target="_blank" rel="noreferrer">{ev.uri}</a> : <span>{ev.uri}</span>}
                      <div className="hash">SHA-256 {Buffer.from(ev.sha256).toString('hex')}</div>
                    </span>
                  </li>
                ))}
              </ol>
            )}

            <h2>Votes</h2>
            {c.votes.length === 0 ? <p className="empty">No votes yet.</p> : (
              <ol className="docket">
                {c.votes.map((v) => (
                  <li key={v.member}>
                    <span className="when">{when(v.cast_at)}</span>
                    <span>
                      <b>{names.get(v.member)}</b> voted
                      <SplitLine split={v.split} names={names} />
                      {v.reason_uri && <div className="hash">Reasons: {v.reason_uri}</div>}
                    </span>
                  </li>
                ))}
              </ol>
            )}

            <h2>Award</h2>
            {decided ? (
              <div className="award">
                <Seal
                  kind={c.outcome.tag === 'PanelDecision' ? 'panel' : 'default'}
                  panel={reg!.terms.panel.length}
                  votes={q?.votes ?? 0}
                  quorum={reg!.terms.quorum}
                />
                <div>
                  <p style={{ margin: 0, fontFamily: 'var(--serif)', fontSize: 'var(--t-lg)' }}>
                    {c.outcome.tag === 'PanelDecision'
                      ? `The panel decided with ${q?.votes ?? reg!.terms.quorum} matching votes.`
                      : 'The panel did not reach a quorum in time, so the default split was paid.'}
                  </p>
                  <ul className="paid">
                    {[...c.paid.entries()].map(([a, v]) => (
                      <li key={a}><span>{names.get(a) ?? <Address a={a} />}</span><span>{amount(v)} {d.symbol}</span></li>
                    ))}
                  </ul>
                  <p className="quiet" style={{ fontSize: 'var(--t-xs)' }}>Amounts before Trustless Work's 0.3% protocol fee.</p>
                </div>
              </div>
            ) : (
              <p className="empty">
                {q ? 'A quorum has voted. Anyone can now settle the case and pay it out.' : 'No award yet.'}
              </p>
            )}
          </>
        )}
      </article>
      {side}
    </div>
  )
}

function FactRow({ label, a }: { label: string; a: string }) {
  return (<><dt>{label}</dt><dd><Address a={a} /></dd></>)
}

function duration(secs: bigint | number) {
  const s = Number(secs)
  if (s % 86400 === 0) return `${s / 86400} day${s === 86400 ? '' : 's'}`
  if (s % 3600 === 0) return `${s / 3600} hour${s === 3600 ? '' : 's'}`
  return `${Math.round(s / 60)} minutes`
}

export function useCase(escrowId: string, sampleState: 'voting' | 'awarded') {
  const [d, setD] = useState<CaseData | null>(null)
  const [err, setErr] = useState('')
  const load = useCallback(async () => {
    setErr('')
    if (escrowId === 'sample') {
      const s = sampleCase(sampleState)
      setD({ ...s, symbol: 'USDC', sample: true })
      return
    }
    try {
      const escrow = await getEscrow(escrowId)
      const [balance, symbol, st] = await Promise.all([
        tokenBalance(escrow.token, escrow.id), tokenSymbol(escrow.token), getLaudoState(escrow.id),
      ])
      setD({ escrow, balance, symbol, registration: st.registration, case: st.case, sample: false })
    } catch (e) {
      setErr(`Couldn't load this escrow on ${config.network}: ${(e as Error).message.slice(0, 160)}`)
    }
  }, [escrowId, sampleState])
  useEffect(() => { load() }, [load])
  return { d, err, reload: load }
}

export function CasePage() {
  const { escrow = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const sampleState = params.get('state') === 'voting' ? 'voting' : 'awarded'
  const { d, err } = useCase(escrow, sampleState)
  const names = useRoles(d)

  if (err) return <section className="paper"><h2>Case file</h2><p className="error">{err}</p></section>
  if (!d) return <section className="paper"><p className="quiet">Reading the escrow…</p></section>

  return (
    <CaseFile
      d={d}
      names={names}
      side={
        <aside className="side">
          {d.sample && (
            <div className="card">
              <h3>Sample case</h3>
              <p>Switch between the case during voting and after the award.</p>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button className="btn" onClick={() => setParams({ state: 'voting' })} aria-pressed={sampleState === 'voting'}>During voting</button>
                <button className="btn" onClick={() => setParams({ state: 'awarded' })} aria-pressed={sampleState === 'awarded'}>Awarded</button>
              </div>
            </div>
          )}
        </aside>
      }
    />
  )
}
