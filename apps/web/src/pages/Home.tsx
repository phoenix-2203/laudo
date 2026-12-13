import { Link } from 'react-router-dom'
import { Accord } from '../components/Accord'
import { Tx } from '../components/Address'
import { CheckForm } from '../components/CheckForm'
import { CasePlayer, EscrowDots, OfferPlayground } from '../components/Landing'
import { C, SOURCES, tr, type SourceId } from '../lib/homeCopy'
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

const srcIndex = (id: SourceId) => SOURCES.findIndex((x) => x.id === id) + 1
function Ref({ ids }: { ids: SourceId[] }) {
  return <>{ids.map((id) => <sup key={id}><a className="src-ref" href={`#src-${id}`} aria-label={`Source ${srcIndex(id)}`}>[{srcIndex(id)}]</a></sup>)}</>
}

export function Home() {
  const { t, lang } = useT()
  const L = lang
  const usd = SCAN.twoPartyUsdc.toLocaleString(lang === 'es' ? 'es-CL' : 'en-US')
  return (
    <>
      <div className="wrap">
        <section className="hero">
          <div>
            <h1>{(() => { const [a, ...b] = t('home.h1').split('. '); return <>{a}.<br /><em className="h1-alt">{b.join('. ')}</em></> })()}</h1>
            <p className="lede">{t('home.lede')}</p>
            <div className="row">
              <Link className="btn" to="/try">{t('home.try')}</Link>
              <a className="btn ghost" href="#how">{tr(C.howH, L)}</a>
            </div>
          </div>
          <LiveCase />
        </section>

        <div className="stats">
          {C.stats.map((x) => (
            <div key={x.n}>
              <div className="n">{x.n}<Ref ids={[x.src]} /></div>
              <div className="t">{tr(x.t, L)}</div>
            </div>
          ))}
        </div>
      </div>

      <section className="section" style={{ borderTop: 0 }}>
        <div className="wrap">
          <h2 style={{ maxWidth: '18ch' }}>{tr(C.problemH, L)}</h2>
          <p className="lede" style={{ marginTop: 14 }}>{tr(C.problemLede, L)}<Ref ids={['twdocs']} /></p>
          <div className="problem-grid">
            <div className="problem-list">
              {C.problems.map((x) => (
                <div key={x.h.en}><h3>{tr(x.h, L)}</h3><p className="muted">{tr(x.p, L)}<Ref ids={x.src} /></p></div>
              ))}
            </div>
            <EscrowDots n={SCAN.twoPartyEscrows} caption={tr(C.dotsCaption, L)} />
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <h2>{t('endings.h2')}</h2>
          <p className="lede" style={{ marginTop: 12 }}>{tr(C.playerLede, L)}</p>
          <CasePlayer />
        </div>
      </section>

      <section className="section">
        <div className="wrap split2">
          <div>
            <h2>{tr(C.playH, L)}</h2>
            <p className="lede" style={{ marginTop: 14 }}>{tr(C.playLede, L)}<Ref ids={['cyber']} /></p>
          </div>
          <OfferPlayground labels={{ client: tr(C.playClient, L), provider: tr(C.playProvider, L), deal: tr(C.playDeal, L), noDeal: tr(C.playNoDeal, L) }} />
        </div>
      </section>

      <section className="section" id="how">
        <div className="wrap">
          <h2>{tr(C.howH, L)}</h2>
          <p className="lede" style={{ marginTop: 12 }}>{tr(C.howLede, L)}</p>
          <ol className="how">
            {C.how.map((x) => <li key={x.h.en}><h3>{tr(x.h, L)}</h3><p className="muted">{tr(x.p, L)}</p></li>)}
          </ol>
          <div className="row" style={{ marginTop: 36 }}>
            <Link className="btn" to="/try">{t('home.try')}</Link>
            <Link className="btn ghost" to="/builders">{t('nav.builders')}</Link>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <h2>{tr(C.whoH, L)}</h2>
          <div className="who">
            {C.who.map((x) => <div key={x.h.en}><h3>{tr(x.h, L)}</h3><p className="muted">{tr(x.p, L)}</p></div>)}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <h2 style={{ marginBottom: 28 }}>{tr(C.cmpH, L)}</h2>
          <div className="scroll-x">
            <table className="cmp">
              <thead><tr><th /><th>{tr(C.cmpCols[0], L)}</th><th>{tr(C.cmpCols[1], L)}</th><th>{tr(C.cmpCols[2], L)}</th></tr></thead>
              <tbody>
                {C.cmpRows.map((r) => (
                  <tr key={r.k.en}><td>{tr(r.k, L)}</td>{r.v.map((v, k) => <td key={k}>{tr(v, L)}{r.k.en === 'Cost to be heard' && k === 2 ? <Ref ids={['upwork']} /> : null}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <h2>{tr(C.guarH, L)}</h2>
          <ul className="guar">{C.guar.map((g) => <li key={g.en}>{tr(g, L)}</li>)}</ul>
          <p style={{ marginTop: 24 }}><Link to="/proof">{lang === 'es' ? 'Ver cada transacción en Pruebas' : 'See every transaction on the Proof page'}</Link></p>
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
          <p className="lede" style={{ marginTop: 12 }}>{t('scan.lede')}<Ref ids={['scan']} /></p>
          <div className="figures">
            <div className="figure"><div className="n">{SCAN.twoPartyEscrows}</div><div className="l">{t('scan.escrows')}</div></div>
            <div className="figure"><div className="n">${usd}</div><div className="l">{t('scan.usdc')}</div></div>
            <div className="figure"><div className="n">{SCAN.singleResolver} / {SCAN.twoPartyEscrows}</div><div className="l">{t('scan.single')}</div></div>
            <div className="figure"><div className="n">{SCAN.disputes}</div><div className="l">{t('scan.disputes')}</div></div>
          </div>
          <p className="note" style={{ marginTop: 32 }}>{t('scan.credit')}</p>
        </div>
      </section>

      <section className="section">
        <div className="wrap" style={{ maxWidth: 820 }}>
          <h2 style={{ marginBottom: 24 }}>{tr(C.faqH, L)}</h2>
          <div className="faq">
            {C.faq.map((x) => <details key={x.q.en}><summary>{tr(x.q, L)}</summary><p>{tr(x.a, L)}</p></details>)}
          </div>
        </div>
      </section>

      <section className="section cta-band">
        <div className="wrap">
          <h2>{tr(C.ctaH, L)}</h2>
          <p className="lede" style={{ margin: '16px auto 32px' }}>{tr(C.ctaP, L)}</p>
          <Link className="btn" to="/try">{t('home.try')}</Link>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <h3 style={{ marginBottom: 12 }}>{tr(C.sourcesH, L)}</h3>
          <ol className="sources">
            {SOURCES.map((x) => <li key={x.id} id={`src-${x.id}`}><a href={x.url} target="_blank" rel="noreferrer">{x.label}</a></li>)}
          </ol>
        </div>
      </section>
    </>
  )
}
