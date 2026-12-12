import { Link, useParams } from 'react-router-dom'
import { Accord } from '../components/Accord'
import { Address } from '../components/Address'
import { Mark } from '../components/Mark'
import { NETS, type Net } from '../config'
import { getEscrow, getLaudoState, tokenSymbol } from '../lib/chain'
import { amount, pct, short } from '../lib/format'
import { useT } from '../lib/i18n'
import { useAsync } from '../lib/useAsync'

const fmt = (unix: number, lang: string) =>
  new Date(unix * 1000).toLocaleString(lang === 'es' ? 'es-CL' : 'en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC'

/** The printable award: what was agreed, what happened, who got what. */
export function AwardPage() {
  const { net: n = 'testnet', escrow = '', milestone = '0' } = useParams()
  const net = (n === 'mainnet' ? 'mainnet' : 'testnet') as Net
  const m = Number(milestone)
  const { t, lang } = useT()
  const es = lang === 'es'
  const q = useAsync(async () => {
    const e = await getEscrow(net, escrow)
    const [s, sym] = await Promise.all([getLaudoState(net, escrow, m), tokenSymbol(net, e.token)])
    return { e, s, sym }
  }, [net, escrow, m])

  if (q.loading) return <div className="wrap" style={{ padding: '72px 24px' }}><p className="muted"><span className="spin" /> {t('common.loading')}</p></div>
  const c = q.data?.s.case
  const reg = q.data?.s.registration
  if (!q.data || !c || !reg || c.outcome === 'Open') {
    return <div className="wrap stack" style={{ padding: '72px 24px' }}><p>{t('award.notYet')}</p><Link to={`/case/${net}/${escrow}`}>{es ? 'Ver el caso' : 'See the case'}</Link></div>
  }
  const { e, s, sym } = q.data
  const name = (a: string) =>
    a === c.client ? (es ? 'el Cliente' : 'the Client') : a === c.provider ? (es ? 'el Freelancer' : 'the Freelancer') : short(a, 5)
  const paidC = c.paid.get(c.client) ?? 0n
  const paidP = c.paid.get(c.provider) ?? 0n
  const tot = [...c.paid.values()].reduce((x, y) => x + y, 0n)
  const providerBps = tot ? Number((paidP * 10_000n) / tot) : 0
  const winners = s.votes.filter((v) => (v.split.get(c.provider) ?? 0) === (s.votes[0]?.split.get(c.provider) ?? -1)).length

  const how: Record<string, string> = es
    ? {
        Settled: 'Las partes llegaron a un acuerdo mediante ofertas selladas. Sus ofertas reveladas se cruzaron y Laudo pagó el punto medio, sin intervención del panel.',
        PanelDecision: `Tras el plazo de pruebas, ${winners} de ${reg.panel.length} miembros del panel votaron por el mismo reparto, alcanzando el quórum de ${reg.quorum}. Laudo ejecutó esa decisión.`,
        DefaultApplied: 'El panel no alcanzó el quórum antes del plazo. Se pagó el reparto por defecto que todas las partes firmaron al registrar los términos.',
      }
    : {
        Settled: 'The parties settled by sealed offers. Their revealed offers overlapped, and Laudo paid the midpoint without the panel.',
        PanelDecision: `After the evidence window, ${winners} of ${reg.panel.length} panel members voted for the same split, meeting the quorum of ${reg.quorum}. Laudo carried out that decision.`,
        DefaultApplied: 'The panel did not reach a quorum before the deadline. The default split every party signed when the terms were registered was paid.',
      }

  return (
    <div className="wrap">
      <div className="row no-print" style={{ justifyContent: 'space-between', paddingTop: 28 }}>
        <Link to={`/case/${net}/${escrow}/${m}`}>← {es ? 'Volver al caso' : 'Back to the case'}</Link>
        <button className="btn ghost small" onClick={() => window.print()}>{t('award.print')}</button>
      </div>
      <article className="award" style={{ ['--mark-gap' as string]: '#f3eef8' }}>
        <div className="mark-row"><Mark size={48} /></div>
        <h1>{t('award.title')}</h1>
        <p className="sub">{es ? 'Caso' : 'Case'} {short(escrow, 6)}{e.multi ? ` · ${es ? 'hito' : 'milestone'} ${m + 1}` : ''} · Stellar {net}</p>
        <hr />
        <p>
          {es
            ? <>En la disputa sobre <em>{e.title || e.engagementId}</em>, entre {name(c.client)} y {name(c.provider)}, por un escrow de Trustless Work de {amount(e.amount)} {sym}, abierta el {fmt(c.openedAt, lang)}:</>
            : <>In the dispute over <em>{e.title || e.engagementId}</em>, between {name(c.client)} and {name(c.provider)}, over a Trustless Work escrow of {amount(e.amount)} {sym}, opened on {fmt(c.openedAt, lang)}:</>}
        </p>
        <p style={{ marginTop: 16 }}>{how[c.outcome]}</p>
        <div style={{ margin: '32px 0 8px' }}><Accord small providerBps={providerBps} /></div>
        <table>
          <thead><tr><th>{es ? 'Parte' : 'Party'}</th><th>{es ? 'Cuenta' : 'Account'}</th><th style={{ textAlign: 'right' }}>{es ? 'Recibió' : 'Received'}</th></tr></thead>
          <tbody>
            <tr><td>{es ? 'Cliente' : 'Client'}</td><td className="mono">{short(c.client, 6)}</td><td style={{ textAlign: 'right' }}>{amount(paidC)} {sym} ({pct(10_000 - providerBps)})</td></tr>
            <tr><td>Freelancer</td><td className="mono">{short(c.provider, 6)}</td><td style={{ textAlign: 'right' }}>{amount(paidP)} {sym} ({pct(providerBps)})</td></tr>
          </tbody>
        </table>
        <hr />
        <table>
          <tbody>
            <tr><th>{es ? 'Panel' : 'Panel'}</th><td>{reg.panel.map((p) => <div key={p} className="mono">{short(p, 6)}{s.votes.some((v) => v.member === p) ? (es ? ' · votó' : ' · voted') : ''}</div>)}</td></tr>
            <tr><th>{es ? 'Quórum' : 'Quorum'}</th><td>{reg.quorum} / {reg.panel.length}</td></tr>
            <tr><th>{es ? 'Pruebas presentadas' : 'Evidence filed'}</th><td>{s.evidence.length}</td></tr>
            <tr><th>{es ? 'Plazo de pruebas' : 'Evidence window'}</th><td>{es ? 'hasta el' : 'until'} {fmt(c.evidenceDeadline, lang)}</td></tr>
            <tr><th>{es ? 'Plazo de votación' : 'Voting window'}</th><td>{es ? 'hasta el' : 'until'} {fmt(c.voteDeadline, lang)}</td></tr>
            <tr><th>{es ? 'Contrato' : 'Contract'}</th><td><Address a={NETS[net].laudoId} net={net} full /></td></tr>
            <tr><th>Escrow</th><td><Address a={escrow} net={net} full /></td></tr>
          </tbody>
        </table>
        <p className="sub" style={{ marginTop: 28 }}>
          {es
            ? 'Este laudo fue leído directamente de la cadena de Stellar. Ninguna persona lo firmó por sí sola; cada paso quedó registrado on-chain.'
            : 'This award was read directly from the Stellar chain. No single person signed it; every step is recorded on chain.'}
        </p>
      </article>
    </div>
  )
}
