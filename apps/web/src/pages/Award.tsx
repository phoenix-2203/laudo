import { Fragment } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Accord } from '../components/Accord'
import { Address } from '../components/Address'
import { Mark } from '../components/Mark'
import { NETS, isKnownBuild, type Net } from '../config'
import { getEscrow, getLaudoState, tokenSymbol } from '../lib/chain'
import { AWARD, AWARD_LANGS, isAwardLang, type AwardLang } from '../lib/awardCopy'
import { amount, pct, short } from '../lib/format'
import { useT } from '../lib/i18n'
import { useAsync } from '../lib/useAsync'

const fmt = (unix: number, locale: string) =>
  new Date(unix * 1000).toLocaleString(locale, { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC'

/** The printable award: what was agreed, what happened, who got what. Readable in EN, ES, TR and PT;
 *  `?lang=tr` in the link opens it in that language. */
export function AwardPage() {
  const { net: n = 'testnet', escrow = '', milestone = '0' } = useParams()
  const net = (n === 'mainnet' ? 'mainnet' : 'testnet') as Net
  const m = Number(milestone)
  const { t, lang: siteLang } = useT()
  const [params, setParams] = useSearchParams()
  const asked = params.get('lang')
  const lang: AwardLang = isAwardLang(asked) ? asked : siteLang
  const L = AWARD[lang]
  const q = useAsync(async () => {
    const e = await getEscrow(net, escrow)
    const [s, sym] = await Promise.all([getLaudoState(net, escrow, m), tokenSymbol(net, e.token)])
    return { e, s, sym }
  }, [net, escrow, m])

  if (q.loading) return <div className="wrap" style={{ padding: '72px 24px' }}><p className="muted"><span className="spin" /> {t('common.loading')}</p></div>
  const c = q.data?.s.case
  const reg = q.data?.s.registration
  if (!q.data || !c || !reg || c.outcome === 'Open') {
    return <div className="wrap stack" style={{ padding: '72px 24px' }}><p>{L.notYet}</p><Link to={`/case/${net}/${escrow}`}>{L.seeCase}</Link></div>
  }
  const { e, s, sym } = q.data
  const name = (a: string) => (a === c.client ? L.theClient : a === c.provider ? L.theProvider : short(a, 5))
  const paidC = c.paid.get(c.client) ?? 0n
  const paidP = c.paid.get(c.provider) ?? 0n
  const tot = [...c.paid.values()].reduce((x, y) => x + y, 0n)
  const providerBps = tot ? Number((paidP * 10_000n) / tot) : 0
  const winners = s.votes.filter((v) => (v.split.get(c.provider) ?? 0) === (s.votes[0]?.split.get(c.provider) ?? -1)).length
  const how: Record<string, string> = {
    Settled: L.settled,
    PanelDecision: L.panel(winners, reg.panel.length, reg.quorum),
    DefaultApplied: L.defaulted,
  }
  const pick = (id: AwardLang) => {
    const next = new URLSearchParams(params)
    next.set('lang', id)
    setParams(next, { replace: true })
  }

  return (
    <div className="wrap">
      <div className="row no-print" style={{ justifyContent: 'space-between', paddingTop: 28, gap: 12, flexWrap: 'wrap' }}>
        <Link to={`/case/${net}/${escrow}/${m}`}>← {L.back}</Link>
        <div className="row" style={{ gap: 12 }}>
          <div className="seg" role="group" aria-label={L.langLabel}>
            {AWARD_LANGS.map((l) => (
              <button key={l.id} type="button" className={l.id === lang ? 'on' : ''} aria-pressed={l.id === lang} title={l.name} lang={l.id} onClick={() => pick(l.id)}>{l.label}</button>
            ))}
          </div>
          <button className="btn ghost small" onClick={() => window.print()}>{L.print}</button>
        </div>
      </div>
      <article className="award" lang={lang}>
        {!isKnownBuild(e.wasm) && <p className="award-warning" role="alert">{L.unknownBuild}</p>}
        <div className="mark-row"><Mark size={48} /></div>
        <h1>{t('award.title')}</h1>
        <p className="sub">{L.sub} · {L.kase} {short(escrow, 6)}{e.multi ? ` · ${L.milestone} ${m + 1}` : ''} · Stellar {net}</p>
        <hr />
        <p>{L.intro({ title: <em>{e.title || e.engagementId}</em>, client: name(c.client), provider: name(c.provider), amount: `${amount(e.amount)} ${sym}`, date: fmt(c.openedAt, L.locale) }).map((x, i) => <Fragment key={i}>{x}</Fragment>)}</p>
        <p style={{ marginTop: 16 }}>{how[c.outcome]}</p>
        <div style={{ margin: '32px 0 8px' }}><Accord small providerBps={providerBps} /></div>
        <table>
          <thead><tr><th>{L.party}</th><th>{L.account}</th><th style={{ textAlign: 'right' }}>{L.received}</th></tr></thead>
          <tbody>
            <tr><td>{L.client}</td><td className="mono">{short(c.client, 6)}</td><td style={{ textAlign: 'right' }}>{amount(paidC)} {sym} ({pct(10_000 - providerBps)})</td></tr>
            <tr><td>{L.provider}</td><td className="mono">{short(c.provider, 6)}</td><td style={{ textAlign: 'right' }}>{amount(paidP)} {sym} ({pct(providerBps)})</td></tr>
          </tbody>
        </table>
        <hr />
        <table>
          <tbody>
            <tr><th>{L.panelH}</th><td>{reg.panel.map((p) => <div key={p} className="mono">{short(p, 6)}{s.votes.some((v) => v.member === p) ? ` · ${L.voted}` : ''}</div>)}</td></tr>
            <tr><th>{L.quorum}</th><td>{reg.quorum} / {reg.panel.length}</td></tr>
            <tr><th>{L.evidence}</th><td>{s.evidence.length}</td></tr>
            <tr><th>{L.evidenceWindow}</th><td>{L.until(fmt(c.evidenceDeadline, L.locale))}</td></tr>
            <tr><th>{L.votingWindow}</th><td>{L.until(fmt(c.voteDeadline, L.locale))}</td></tr>
            <tr><th>{L.contract}</th><td><Address a={NETS[net].laudoId} net={net} full /></td></tr>
            <tr><th>{L.escrow}</th><td><Address a={escrow} net={net} full /></td></tr>
          </tbody>
        </table>
        <p className="sub" style={{ marginTop: 28 }}>{L.foot}</p>
      </article>
    </div>
  )
}
