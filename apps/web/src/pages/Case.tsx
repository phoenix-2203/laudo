import { useWallet } from '../lib/useWallet'
import { Buffer } from 'buffer'
import type { ReactNode } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import type { Case as LaudoCase, Registration } from '@laudo/client'
import { config } from '../config'
import { Address } from '../components/Address'
import { Seal } from '../components/Seal'
import { CaseActions } from '../components/CaseActions'
import { amount, pct, until, when } from '../lib/format'
import { phaseOf, quorumSplit, useCase, useRoles, type CaseData } from '../lib/case'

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
  // Each stage gets at least a fifth of the bar so its label fits; the "now" marker
  // is placed within the stage it falls in.
  const raw = [ev, vo, (ev + vo) * 0.25]
  const sum = raw.reduce((a, b) => a + b, 0)
  const w = raw.map((x) => Math.max(x / sum, 0.2))
  const ws = w.map((x) => x / w.reduce((a, b) => a + b, 0))
  const t = Date.now() / 1000 - Number(c.opened_at)
  const seg = t < ev ? 0 : t < ev + vo ? 1 : 2
  const start = [0, ev, ev + vo][seg]
  const within = Math.min(1, Math.max(0, (t - start) / raw[seg]))
  const pos = ws.slice(0, seg).reduce((a, b) => a + b, 0) + ws[seg] * within
  const cols = ws.map((x) => `${x}fr`).join(' ')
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
  const { address: me } = useWallet()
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

        {!reg && !e.resolvers.includes(config.laudoId) && (
          <>
            <h2>Laudo is not this escrow's resolver</h2>
            <p>
              {e.resolvers.length === 1 ? 'One key' : `Each of ${e.resolvers.length} resolvers`} can settle this escrow
              on {e.resolvers.length === 1 ? 'its' : 'their'} own, without a vote.{' '}
              {e.resolved && 'It has already been settled that way. '}
              <Link to={`/?escrow=${e.id}`}>See who can move the money</Link>.
            </p>
          </>
        )}
        {!reg && e.resolvers.includes(config.laudoId) && (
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
              <dd>{reg.terms.panel.map((a, i) => (<span key={a}>{i > 0 && ', '}<Address a={a} label={a === me ? `member ${i + 1} (you)` : `member ${i + 1}`} /></span>))}</dd>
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
  const m = Math.round(s / 60)
  return `${m} minute${m === 1 ? '' : 's'}`
}

export function CasePage() {
  const { escrow = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const sampleState = params.get('state') === 'voting' ? 'voting' : 'awarded'
  const { d, err, reload } = useCase(escrow, sampleState)
  const { address: me } = useWallet()
  const names = useRoles(d, me)

  if (err) return <section className="paper"><h2>Case file</h2><p className="error">{err}</p></section>
  if (!d) return <section className="paper"><p className="quiet">Reading the escrow…</p></section>

  return (
    <CaseFile
      d={d}
      names={names}
      side={
        <aside className="side">
          <CaseActions d={d} names={names} onDone={reload} />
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
