import { Link } from 'react-router-dom'
import { Accord } from '../components/Accord'
import { Tx } from '../components/Address'
import { CheckForm } from '../components/CheckForm'
import { getEscrow, getLaudoState, tokenSymbol } from '../lib/chain'
import { useT } from '../lib/i18n'
import { HERO_ESCROW, RUN, SCAN } from '../lib/proof'
import { useAsync } from '../lib/useAsync'

const OUTCOME_BADGE: Record<string, string> = { Settled: 'lav', PanelDecision: 'good', DefaultApplied: '' }

function LiveCase() {
  const { t, lang } = useT()
  const live = useAsync(async () => {
    const [esc, st] = await Promise.all([getEscrow('testnet', HERO_ESCROW), getLaudoState('testnet', HERO_ESCROW, 0, RUN.laudo)])
    return { esc, st, sym: await tokenSymbol('testnet', esc.token) }
  }, [])
  const c = live.data?.st.case
  const reg = live.data?.st.registration
  const client = c ? c.paid.get(c.client) ?? 0n : 0n
  const provider = c ? c.paid.get(c.provider) ?? 0n : 0n
  const total = client + provider
  const bps = total > 0n ? Number((provider * 10_000n) / total) : 7000
  const votes = live.data?.st.votes.length ?? 0
  const run = RUN.runs.SingleMain
  return (
    <figure className="case-card" style={{ margin: 0 }} aria-busy={live.loading}>
      <div className="head">
        <span className="title">{live.data?.esc.title || t('home.cardTitle')}</span>
        {c && <span className={`badge ${OUTCOME_BADGE[c.outcome] ?? ''}`}>{t(`try.done.${c.outcome}` as never)}</span>}
      </div>
      <Accord providerBps={bps} client={c ? client : undefined} provider={c ? provider : undefined} symbol={live.data?.sym}
        clientLabel={lang === 'es' ? 'Cliente' : 'Client'} providerLabel="Freelancer" />
      <figcaption className="foot">
        {live.loading && <span><span className="spin" /> {t('common.loading')}</span>}
        {live.error ? <span className="error">{String(live.error).slice(0, 80)}</span> : null}
        {c && reg && (
          <>
            <span>{lang === 'es' ? `${votes} de ${reg.panel.length} votos del panel` : `${votes} of ${reg.panel.length} panel votes`}</span>
            <span><Tx hash={run.txs.execute} label={lang === 'es' ? 'Ver el pago' : 'See the payout'} /></span>
            <span><Link to={`/award/testnet/${HERO_ESCROW}`}>{lang === 'es' ? 'Leer el laudo' : 'Read the award'}</Link></span>
          </>
        )}
        <span style={{ marginLeft: 'auto' }}>{t('home.cardFoot')}</span>
      </figcaption>
    </figure>
  )
}

export function Home() {
  const { t, lang } = useT()
  const usd = SCAN.twoPartyUsdc.toLocaleString(lang === 'es' ? 'es-CL' : 'en-US')
  return (
    <>
      <div className="wrap">
        <section className="hero">
          <div>
            <h1>{t('home.h1')}</h1>
            <p className="lede">{t('home.lede')}</p>
            <div className="row">
              <Link className="btn" to="/try">{t('home.try')}</Link>
              <a className="btn ghost" href="#check">{t('home.check')}</a>
            </div>
          </div>
          <LiveCase />
        </section>
      </div>

      <section className="section">
        <div className="wrap">
          <h2>{t('endings.h2')}</h2>
          <p className="lede" style={{ marginTop: 12 }}>{t('endings.lede')}</p>
          <div className="endings">
            <article className="ending settle"><h3>{t('endings.settle.h')}</h3><p className="muted">{t('endings.settle.p')}</p></article>
            <article className="ending panel-decides"><h3>{t('endings.panel.h')}</h3><p className="muted">{t('endings.panel.p')}</p></article>
            <article className="ending silence"><h3>{t('endings.silence.h')}</h3><p className="muted">{t('endings.silence.p')}</p></article>
          </div>
        </div>
      </section>

      <section className="section" id="check">
        <div className="wrap" style={{ maxWidth: 760 }}>
          <h2>{t('check.h2')}</h2>
          <p className="lede" style={{ margin: '12px 0 28px' }}>{t('check.lede')}</p>
          <CheckForm />
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <h2>{t('scan.h2')}</h2>
          <p className="lede" style={{ marginTop: 12 }}>{t('scan.lede')}</p>
          <div className="figures">
            <div className="figure"><div className="n">{SCAN.twoPartyEscrows}</div><div className="l">{t('scan.escrows')}</div></div>
            <div className="figure"><div className="n">${usd}</div><div className="l">{t('scan.usdc')}</div></div>
            <div className="figure"><div className="n">{SCAN.singleResolver} / {SCAN.twoPartyEscrows}</div><div className="l">{t('scan.single')}</div></div>
            <div className="figure"><div className="n">{SCAN.disputes}</div><div className="l">{t('scan.disputes')}</div></div>
          </div>
          <p className="note" style={{ marginTop: 32 }}>{t('scan.credit')}</p>
        </div>
      </section>
    </>
  )
}
