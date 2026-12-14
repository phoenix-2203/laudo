import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Accord } from '../components/Accord'
import { Address, Tx } from '../components/Address'
import { SignIn } from '../components/SignIn'
import { getLaudoState, waitForLedgerTime, type CaseView } from '../lib/chain'
import {
  clientEvidence, execute, fileEvidence, panelVotes, revealOffers, sealOffers, setUp, type Demo, type Step,
} from '../lib/demo'
import { explain } from '../lib/errors'
import { pct } from '../lib/format'
import { useT, type I18nKey } from '../lib/i18n'
import { clearRun, loadRun, recentRuns, rememberRun, saveRun, type Phase } from '../lib/tryStore'
import { useWallet } from '../lib/useWallet'

const STEPS: Step[] = ['accounts', 'deploy', 'init', 'terms', 'fund', 'dispute', 'open']

export function TryPage() {
  const w = useWallet()
  const { t, lang } = useT()
  // A run survives a reload, a visit to another page, or a new tab in this browser.
  const [saved] = useState(loadRun)
  const [phase, setPhase] = useState<Phase>(() => (saved?.phase === 'setting' ? 'ready' : saved?.demo ? saved.phase : 'ready'))
  const [step, setStep] = useState<Step | null>(null)
  const [demo, setDemo] = useState<Demo | null>(saved?.demo ?? null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [ask, setAsk] = useState(7000)
  const [noDeal, setNoDeal] = useState(saved?.noDeal ?? false)
  const [evidence, setEvidence] = useState(saved?.evidence ?? '')
  const [filed, setFiled] = useState(saved?.filed ?? false)
  const [recent, setRecent] = useState(recentRuns)
  const [copied, setCopied] = useState(false)
  const [interrupted] = useState(saved?.phase === 'setting')
  const [left, setLeft] = useState<number | null>(null)
  const [result, setResult] = useState<CaseView | null>(null)
  const top = useRef<HTMLDivElement>(null)

  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [phase])

  // Save after every change, and again when a step adds a transaction to the run.
  const state = useRef({ demo, phase, noDeal, filed, evidence, pending: busy })
  state.current = { demo, phase, noDeal, filed, evidence, pending: busy }
  const persist = () => saveRun(state.current)
  useEffect(persist, [demo, phase, noDeal, filed, evidence, busy])

  const run = async (label: string, f: () => Promise<void>) => {
    setError('')
    setBusy(label)
    state.current.pending = label
    persist()
    try {
      await f()
    } catch (e) {
      setError(explain(e))
    } finally {
      setBusy('')
      setLeft(null)
      state.current.pending = ''
      persist()
    }
  }

  const finish = async (d: Demo) => {
    const s = await getLaudoState('testnet', d.escrow)
    setResult(s.case)
    setPhase('done')
    if (s.case) {
      rememberRun({ escrow: d.escrow, at: new Date().toISOString(), wallet: d.judge, outcome: s.case.outcome })
      setRecent(recentRuns())
    }
  }

  // Coming back to a saved run: read where the case is now and pick up anything that was running.
  useEffect(() => {
    const d = saved?.demo
    if (!saved || !d?.escrow) return
    void (async () => {
      const s = await getLaudoState('testnet', d.escrow).catch(() => null)
      if (s?.case && s.case.outcome !== 'Open') return run('resume', () => finish(d))
      if (saved.pending === 'votes') return panelDecides()
      if (saved.phase === 'silence') return silence()
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const start = () =>
    run('setup', async () => {
      setPhase('setting')
      const d = await setUp(w.address, w.authorize, setStep)
      setDemo(d)
      rememberRun({ escrow: d.escrow, at: new Date().toISOString(), wallet: w.address })
      setRecent(recentRuns())
      setStep(null)
      setPhase('choose')
    }).then(() => setPhase((p) => (p === 'setting' ? 'ready' : p)))

  const offer = () =>
    run('offer', async () => {
      const d = demo!
      setNoDeal(false)
      await sealOffers(d, ask, w.authorize)
      const settled = await revealOffers(d, w.authorize)
      if (settled) await finish(d)
      else setNoDeal(true)
    })

  const toPanel = () =>
    run('panel', async () => {
      const d = demo!
      setPhase('panel')
      await clientEvidence(d)
    })

  const fileMine = () =>
    run('file', async () => {
      const text = new TextEncoder().encode(evidence.trim())
      const sha = new Uint8Array(await crypto.subtle.digest('SHA-256', text))
      await fileEvidence(demo!, evidence.trim(), sha, w.authorize)
      setFiled(true)
    })

  const panelDecides = () =>
    run('votes', async () => {
      const d = demo!
      const s = await getLaudoState('testnet', d.escrow)
      await waitForLedgerTime('testnet', s.case!.evidenceDeadline, setLeft)
      setLeft(null)
      // The bot panel reads the file: evidence from you tips it your way.
      await panelVotes(d, filed ? 7000 : 4000)
      await execute(d)
      await finish(d)
    })

  const silence = () =>
    run('silence', async () => {
      const d = demo!
      setPhase('silence')
      const s = await getLaudoState('testnet', d.escrow)
      await waitForLedgerTime('testnet', s.case!.voteDeadline, setLeft)
      setLeft(null)
      await execute(d)
      await finish(d)
    })

  const reset = () => {
    clearRun()
    setPhase('ready'); setDemo(null); setResult(null); setNoDeal(false); setFiled(false); setEvidence(''); setError('')
  }
  const copyEscrow = () => {
    if (!demo) return
    void navigator.clipboard?.writeText(demo.escrow)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  // Signing steps need the wallet this case was set up with.
  const otherWallet = !!(demo && w.address && w.address !== demo.judge)
  const needsWallet = !!demo && phase !== 'done'

  const es = lang === 'es'
  const done = (s: Step) => STEPS.indexOf(s) < (step ? STEPS.indexOf(step) : demo ? STEPS.length : -1)
  const txFor: Partial<Record<Step, string>> = demo?.txs ?? {}

  return (
    <div className="wrap" ref={top} style={{ padding: '56px 24px 80px', scrollMarginTop: 40 }}>
      <h1>{t('try.h1')}</h1>
      <p className="lede" style={{ margin: '16px 0 40px' }}>{t('try.lede')}</p>

      <div className="try-grid">
        <aside className="panel flat">
          <h3 style={{ marginBottom: 16 }}>{es ? 'El escrow' : 'The escrow'}</h3>
          <ol className="timeline">
            {STEPS.map((s) => (
              <li key={s} className={done(s) ? 'done' : step === s ? 'now' : ''}>
                <div className="t">{t(`try.step.${s}` as I18nKey)}</div>
                <div className="d">
                  {step === s && <span className="spin" />}
                  {done(s) && txFor[s] && <Tx hash={txFor[s]!} />}
                </div>
              </li>
            ))}
          </ol>
          {demo && (
            <p className="small muted">
              {es ? 'Escrow' : 'Escrow'} <Address a={demo.escrow} />{' '}
              <button type="button" className="btn quiet small" onClick={copyEscrow} aria-label={es ? 'Copiar la dirección del escrow' : 'Copy the escrow address'}>
                {copied ? (es ? 'Copiada' : 'Copied') : (es ? 'Copiar' : 'Copy')}
              </button>{' · '}
              <Link to={`/case/testnet/${demo.escrow}`}>{es ? 'Ver el caso' : 'Open the case'}</Link>
            </p>
          )}
          {recent.filter((r) => r.escrow !== demo?.escrow).length > 0 && (
            <div className="small" style={{ marginTop: 20 }}>
              <p className="muted" style={{ marginBottom: 6 }}>{es ? 'Tus casos recientes en este navegador' : 'Your recent cases in this browser'}</p>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {recent.filter((r) => r.escrow !== demo?.escrow).slice(0, 5).map((r) => (
                  <li key={r.escrow}>
                    <Link className="mono" to={`/case/testnet/${r.escrow}`}>{r.escrow.slice(0, 6)}…{r.escrow.slice(-4)}</Link>
                    {r.outcome && <> · <Link to={`/award/testnet/${r.escrow}`}>{es ? 'laudo' : 'award'}</Link></>}
                  </li>
                ))}
              </ul>
              <p style={{ marginTop: 6 }}><Link to="/history">{es ? 'Ver todo el historial' : 'See the full history'}</Link></p>
            </div>
          )}
        </aside>

        <section className="panel" aria-live="polite" data-run={demo ? JSON.stringify({ escrow: demo.escrow, judge: w.address, txs: demo.txs }) : undefined}>
          {interrupted && !demo && (
            <p className="note warn" style={{ marginBottom: 16 }}>
              {es ? 'La página se cerró mientras se creaba el escrow, así que empieza de nuevo. Nada de lo que se alcanzó a crear usa dinero real.' : 'The page closed while the escrow was being set up, so start again. Nothing set up so far uses real money.'}
            </p>
          )}
          {!w.address && (!demo || ['choose', 'offer', 'panel'].includes(phase)) && (
            <>
              {needsWallet && (
                <p className="note" style={{ marginBottom: 16 }}>
                  {es ? 'Tu caso sigue aquí. Vuelve a entrar con la misma billetera ' : 'Your case is still here. Sign in again with the same wallet '}
                  (<Address a={demo!.judge} />){es ? ' para firmar los pasos que te tocan.' : ' to sign the steps that are yours.'}
                </p>
              )}
              <h3 style={{ marginBottom: 16 }}>{t('try.who')}</h3>
              <SignIn />
            </>
          )}
          {otherWallet && phase !== 'done' && (
            <div className="note warn" style={{ marginBottom: 16 }}>
              {es ? 'Este caso es de otra billetera (' : 'This case belongs to another wallet ('}<Address a={demo!.judge} />
              {es ? '). Entra con esa para firmar, o empieza un caso nuevo.' : '). Sign in with that one to sign, or start a new case.'}{' '}
              <button type="button" className="btn ghost small" onClick={reset}>{es ? 'Empezar un caso nuevo' : 'Start a new case'}</button>
            </div>
          )}

          {w.address && phase === 'ready' && (
            <div className="stack">
              <h3>{es ? 'Listo' : 'Ready'}</h3>
              <p className="muted">
                {es
                  ? 'Crearemos un escrow real de Trustless Work con Laudo como único resolvedor. Firmarás dos veces: los términos y tu oferta o tus pruebas. Las comisiones de testnet corren por nuestra cuenta.'
                  : 'We’ll create a real Trustless Work escrow with Laudo as its only resolver. You’ll sign twice: the terms, then your offer or evidence. We pay the testnet fees.'}
              </p>
              <p className="small muted">{es ? 'Tú:' : 'You:'} <Address a={w.address} /></p>
              <button className="btn" onClick={start} disabled={!!busy}>{t('try.start')}</button>
            </div>
          )}

          {phase === 'setting' && (
            <div className="stack">
              <h3>{es ? 'Creando el escrow…' : 'Setting up the escrow…'}</h3>
              <p className="muted">{step && t(`try.step.${step}` as I18nKey)}</p>
              {step === 'terms' && (
                <p className="note">{es ? 'Tu billetera te pedirá firmar los términos.' : 'Your wallet will ask you to sign the terms.'}</p>
              )}
            </div>
          )}

          {phase === 'choose' && demo && (
            <div className="stack">
              <h3>{t('try.choose')}</h3>
              <p className="muted small">
                {es ? 'El cliente disputó: ' : 'The client disputed: '}<em>“The homepage shipped late and breaks on mobile”</em>
              </p>
              {noDeal && <p className="note warn">{t('try.noDeal')}</p>}
              <div className="choice">
                <button onClick={() => setPhase('offer')} disabled={!!busy}><strong>{t('try.offer.h')}</strong><span>{t('try.offer.p')}</span></button>
                <button onClick={toPanel} disabled={!!busy}><strong>{t('try.panel.h')}</strong><span>{t('try.panel.p')}</span></button>
                <button onClick={silence} disabled={!!busy}><strong>{t('try.silence.h')}</strong><span>{t('try.silence.p')}</span></button>
              </div>
            </div>
          )}

          {phase === 'offer' && demo && (
            <div className="stack" style={{ ['--gap' as string]: '20px' }}>
              <h3>{t('try.offer.h')}</h3>
              <div className="slider">
                <label htmlFor="ask">{t('try.ask')}</label>
                <div className="count">{pct(ask)}</div>
                <input id="ask" type="range" min={1000} max={9500} step={100} value={ask} onChange={(e) => setAsk(Number(e.target.value))} disabled={!!busy} />
                <Accord providerBps={ask} small />
                <p className="small muted">
                  {es
                    ? `De 100 XLM, pides ${ask / 100} XLM. El cliente sella su propio límite; ninguno ve la cifra del otro hasta revelar.`
                    : `Of 100 XLM, you ask for ${ask / 100} XLM. The client seals its own limit; neither sees the other’s number until both reveal.`}
                </p>
              </div>
              {noDeal && <p className="note warn">{t('try.noDeal')}</p>}
              <div className="row">
                <button className="btn" onClick={offer} disabled={!!busy || !w.address || otherWallet}>{busy === 'offer' && <span className="spin" />} {t('try.seal')}</button>
                {noDeal && <button className="btn ghost" onClick={toPanel} disabled={!!busy}>{t('try.panel.h')}</button>}
              </div>
            </div>
          )}

          {phase === 'panel' && demo && (
            <div className="stack" style={{ ['--gap' as string]: '20px' }}>
              <h3>{t('try.panel.h')}</h3>
              <p className="muted small">
                {es ? 'El cliente ya presentó capturas de pantalla. Tienes 60 segundos para presentar las tuyas.' : 'The client has filed screenshots. You have 60 seconds to file yours.'}
              </p>
              {!filed ? (
                <div className="stack" style={{ ['--gap' as string]: '10px' }}>
                  <label>
                    {t('try.evidence')}
                    <input value={evidence} onChange={(e) => setEvidence(e.target.value)} placeholder="https://github.com/you/homepage/pull/12" maxLength={200} />
                  </label>
                  <div className="row">
                    <button className="btn quiet" onClick={fileMine} disabled={!!busy || !evidence.trim() || !w.address || otherWallet}>{busy === 'file' && <span className="spin" />} {t('try.file')}</button>
                    <button className="btn" onClick={panelDecides} disabled={!!busy}>{t('try.votes')}</button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="note good">{es ? 'Pruebas presentadas. Su SHA-256 quedó registrado en la cadena.' : 'Evidence filed. Its SHA-256 is now on chain.'}</p>
                  <button className="btn" onClick={panelDecides} disabled={!!busy}>{t('try.votes')}</button>
                </>
              )}
              {busy === 'votes' && (
                <p className="muted">
                  <span className="spin" />{' '}
                  {left != null ? `${t('try.waitEvidence')}: ${left}s` : es ? 'El panel vota y se ejecuta el pago…' : 'The panel votes, then the payout runs…'}
                </p>
              )}
            </div>
          )}

          {phase === 'silence' && (
            <div className="stack">
              <h3>{t('try.silence.h')}</h3>
              <p className="muted">
                <span className="spin" />{' '}
                {left != null ? `${t('try.waitVote')}: ${left}s` : es ? 'Ejecutando el reparto por defecto…' : 'Paying the default split…'}
              </p>
              <p className="small muted">{es ? 'Cualquiera puede ejecutar el caso vencido; nadie decide.' : 'Anyone can execute an overdue case; nobody decides.'}</p>
            </div>
          )}

          {phase === 'done' && result && demo && (
            <div className="stack" style={{ ['--gap' as string]: '24px' }}>
              <div className="spread">
                <h3>{t(`try.done.${result.outcome}` as I18nKey)}</h3>
                {demo.txs.execute ? <Tx hash={demo.txs.execute} /> : demo.txs[`revealYou${demo.round}`] && <Tx hash={demo.txs[`revealYou${demo.round}`]} />}
              </div>
              {(() => {
                const c = result.paid.get(result.client) ?? 0n
                const p = result.paid.get(result.provider) ?? 0n
                const tot = c + p
                return (
                  <Accord providerBps={tot ? Number((p * 10_000n) / tot) : 0} client={c} provider={p} symbol="XLM"
                    clientLabel={t('try.client')} providerLabel={t('try.you')} />
                )
              })()}
              <p className="small muted">
                {es ? 'Trustless Work y la plataforma cobran sus comisiones antes del pago.' : 'Trustless Work and the platform take their fees before the payout.'}
              </p>
              <div className="row">
                <Link className="btn" to={`/award/testnet/${demo.escrow}`}>{t('try.award')}</Link>
                <button className="btn ghost" onClick={reset}>{t('try.again')}</button>
              </div>
            </div>
          )}

          {error && (
            <div className="stack" style={{ marginTop: 20 }}>
              <p className="error" role="alert">{error}</p>
              {phase === 'ready' && w.address && <button className="btn ghost small" onClick={start}>{t('common.retry')}</button>}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
