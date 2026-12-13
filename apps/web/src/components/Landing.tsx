import { useEffect, useRef, useState } from 'react'
import { useT } from '../lib/i18n'
import { Accord } from './Accord'

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Fires once when the element scrolls into view. */
function useSeen<T extends Element>(threshold = 0.35) {
  const ref = useRef<T>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || seen) return
    if (typeof IntersectionObserver === 'undefined') { setSeen(true); return }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect() } }, { threshold })
    io.observe(el)
    return () => io.disconnect()
  }, [seen, threshold])
  return { ref, seen }
}

/* ------------------------------------------------------------------ the case player */

type Ending = 'settle' | 'panel' | 'silence'
type Frame = {
  cap: [string, string]
  client?: 'sealed' | number
  provider?: 'sealed' | number
  overlap?: boolean
  evidence?: [string, string][]
  votes?: (number | null)[]
  clock?: [string, string]
  split?: number
  done?: boolean
}

const SCRIPT: Record<Ending, Frame[]> = {
  settle: [
    { cap: ['The client disputes the $1,000 milestone. Laudo opens a case.', 'El cliente disputa el hito de 1.000 dólares. Laudo abre un caso.'] },
    { cap: ['The client seals the most it will give. Nobody can see it.', 'El cliente sella lo máximo que daría. Nadie puede verlo.'], client: 'sealed' },
    { cap: ['The freelancer seals the least they will take.', 'El freelancer sella lo mínimo que aceptaría.'], client: 'sealed', provider: 'sealed' },
    { cap: ['Both reveal: up to 75% from the client, at least 65% for the freelancer. They overlap.', 'Ambos revelan: hasta 75% del cliente, al menos 65% para el freelancer. Se cruzan.'], client: 7500, provider: 6500, overlap: true },
    { cap: ['Laudo pays the midpoint, 70%. Settled in minutes, no panel needed.', 'Laudo paga el punto medio, 70%. Acuerdo en minutos, sin panel.'], client: 7500, provider: 6500, overlap: true, split: 7000, done: true },
  ],
  panel: [
    { cap: ['The client disputes the $1,000 milestone. Laudo opens a case.', 'El cliente disputa el hito de 1.000 dólares. Laudo abre un caso.'] },
    { cap: ['Both seal offers. The client will give 40%; the freelancer wants 80%.', 'Ambos sellan ofertas. El cliente daría 40%; el freelancer quiere 80%.'], client: 4000, provider: 8000, overlap: false },
    { cap: ['No overlap, and neither learns the other’s number. Evidence opens.', 'No se cruzan, y ninguno conoce la cifra del otro. Se abren las pruebas.'], client: 'sealed', provider: 'sealed', evidence: [['Client', 'mobile-bugs.png']] },
    { cap: ['The freelancer files the pull request and the deploy log. Each link is fingerprinted on chain.', 'El freelancer presenta el pull request y el registro del despliegue. Cada enlace queda con su huella en la cadena.'], client: 'sealed', provider: 'sealed', evidence: [['Client', 'mobile-bugs.png'], ['Freelancer', 'PR #12, deploy log']] },
    { cap: ['The evidence window closes. The panel starts voting.', 'Cierra el plazo de pruebas. El panel empieza a votar.'], client: 'sealed', provider: 'sealed', evidence: [['Client', 'mobile-bugs.png'], ['Freelancer', 'PR #12, deploy log']], votes: [7000, null, null], clock: ['Voting', 'Votación'] },
    { cap: ['Two of three panel members vote 70% to the freelancer. That’s the quorum.', 'Dos de tres miembros votan 70% para el freelancer. Es el quórum.'], client: 'sealed', provider: 'sealed', evidence: [['Client', 'mobile-bugs.png'], ['Freelancer', 'PR #12, deploy log']], votes: [7000, null, 7000], clock: ['Quorum', 'Quórum'] },
    { cap: ['Anyone calls execute: $700 to the freelancer, $300 back to the client.', 'Cualquiera ejecuta: 700 dólares al freelancer, 300 de vuelta al cliente.'], client: 'sealed', provider: 'sealed', evidence: [['Client', 'mobile-bugs.png'], ['Freelancer', 'PR #12, deploy log']], votes: [7000, null, 7000], split: 7000, done: true },
  ],
  silence: [
    { cap: ['The client disputes the $1,000 milestone. Laudo opens a case.', 'El cliente disputa el hito de 1.000 dólares. Laudo abre un caso.'] },
    { cap: ['Nobody makes an offer. Nobody files evidence.', 'Nadie hace una oferta. Nadie presenta pruebas.'], clock: ['Evidence closes', 'Cierran las pruebas'] },
    { cap: ['The panel goes quiet too. The voting window runs out.', 'El panel también calla. Vence el plazo de votación.'], votes: [null, null, null], clock: ['Voting closes', 'Cierra la votación'] },
    { cap: ['No quorum, so the default split everyone signed applies: 50/50. The money never sits frozen.', 'Sin quórum, se aplica el reparto por defecto que todos firmaron: 50/50. El dinero nunca queda congelado.'], votes: [null, null, null], split: 5000, done: true },
  ],
}

export function CasePlayer() {
  const { lang } = useT()
  const es = lang === 'es'
  const i = es ? 1 : 0
  const [ending, setEnding] = useState<Ending>('panel')
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const { ref, seen } = useSeen<HTMLDivElement>()
  const frames = SCRIPT[ending]
  const f = frames[step]

  useEffect(() => {
    if (!seen) return
    if (reduced()) { setStep(frames.length - 1); return }
    setPlaying(true)
  }, [seen, frames.length])

  useEffect(() => {
    if (!playing) return
    if (step >= frames.length - 1) { setPlaying(false); return }
    const id = setTimeout(() => setStep((s) => s + 1), step === 0 ? 1400 : 2300)
    return () => clearTimeout(id)
  }, [playing, step, frames.length])

  const choose = (e: Ending) => {
    setEnding(e)
    setStep(reduced() ? SCRIPT[e].length - 1 : 0)
    setPlaying(!reduced())
  }

  const offer = (v: 'sealed' | number | undefined, side: 'c' | 'p') =>
    v === undefined ? <span className="chip empty">{es ? 'sin oferta' : 'no offer'}</span>
      : v === 'sealed' ? <span className={`chip sealed ${side}`}><LockIcon /> {es ? 'sellada' : 'sealed'}</span>
        : <span className={`chip open ${side}`}>{v / 100}%</span>

  const names: [string, string][] = [['Ana', 'Ana'], ['Ben', 'Ben'], ['Chi', 'Chi']]

  return (
    <div className="player" ref={ref}>
      <div className="seg" role="tablist" aria-label={es ? 'Final' : 'Ending'}>
        {([['settle', ['You settle', 'Llegan a acuerdo']], ['panel', ['The panel decides', 'Decide el panel']], ['silence', ['Nobody acts', 'Nadie actúa']]] as [Ending, [string, string]][]).map(([k, t]) => (
          <button key={k} role="tab" aria-selected={ending === k} aria-pressed={ending === k} onClick={() => choose(k)}>{t[i]}</button>
        ))}
      </div>

      <div className="stage">
        <div className="parties">
          <div className="party c">
            <span className="pname">{es ? 'Cliente' : 'Client'}</span>
            {offer(f.client, 'c')}
          </div>
          <div className={`meet${f.overlap === true ? ' yes' : f.overlap === false ? ' no' : ''}`} aria-hidden="true">
            {f.overlap === true ? '⟷' : f.overlap === false ? '×' : ''}
          </div>
          <div className="party p">
            <span className="pname">Freelancer</span>
            {offer(f.provider, 'p')}
          </div>
        </div>

        <div className="mid">
          <div className="evidence">
            <span className="lbl">{es ? 'Pruebas' : 'Evidence'}</span>
            {(f.evidence ?? []).length === 0 ? <span className="muted small">—</span> : f.evidence!.map(([w, x]) => (
              <span key={x} className={`ev ${w === 'Client' ? 'c' : 'p'}`}><span className="small muted">{w === 'Client' ? (es ? 'Cliente' : 'Client') : 'Freelancer'}</span> {x}</span>
            ))}
          </div>
          <div className="panelists">
            <span className="lbl">{es ? 'Panel' : 'Panel'}{f.clock ? <span className="clock"> · {f.clock[i]}</span> : null}</span>
            <div className="row" style={{ gap: 10 }}>
              {names.map((n, k) => {
                const v = f.votes?.[k]
                return (
                  <span key={n[0]} className={`juror${v ? ' voted' : ''}`}>
                    <span className="face" aria-hidden="true">{n[0][0]}</span>
                    <span className="small">{v ? `${v / 100}%` : f.votes ? (es ? 'no vota' : 'silent') : ''}</span>
                  </span>
                )
              })}
            </div>
          </div>
        </div>

        <div className="result">
          <Accord providerBps={f.split ?? 5000} small />
          <div className="spread small" style={{ marginTop: 8 }}>
            <span style={{ color: 'var(--lavender)' }}>{es ? 'Cliente' : 'Client'} {f.split != null ? `$${(10000 - f.split) / 10}` : ''}</span>
            <span style={{ color: 'var(--sage)' }}>Freelancer {f.split != null ? `$${f.split / 10}` : ''}</span>
          </div>
        </div>

        <p className="caption" aria-live="polite">{f.cap[i]}</p>
        <div className="row small" style={{ justifyContent: 'space-between' }}>
          <span className="dots" aria-hidden="true">{frames.map((_, k) => <span key={k} className={k <= step ? 'on' : ''} />)}</span>
          {f.done && <button className="btn ghost small" onClick={() => choose(ending)}>{es ? 'Ver de nuevo' : 'Play again'}</button>}
        </div>
      </div>
    </div>
  )
}

function LockIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true" style={{ verticalAlign: '-1px' }}>
      <rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor" />
      <path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  )
}

/* ------------------------------------------------------------------ sealed-offer playground */

export function OfferPlayground({ labels }: { labels: { client: string; provider: string; deal: string; noDeal: string } }) {
  const [c, setC] = useState(70)
  const [p, setP] = useState(60)
  const deal = c >= p
  const mid = (c + p) / 2
  return (
    <div className="playground">
      <div className="slider">
        <label htmlFor="pc">{labels.client}</label>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input id="pc" type="range" min={0} max={100} value={c} onChange={(e) => setC(Number(e.target.value))} style={{ accentColor: 'var(--lavender)' }} />
          <span className="count small-count" style={{ color: 'var(--lavender)' }}>{c}%</span>
        </div>
      </div>
      <div className="slider">
        <label htmlFor="pp">{labels.provider}</label>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input id="pp" type="range" min={0} max={100} value={p} onChange={(e) => setP(Number(e.target.value))} />
          <span className="count small-count" style={{ color: 'var(--sage)' }}>{p}%</span>
        </div>
      </div>
      <div className="range-track" aria-hidden="true">
        <span className="zone" style={{ left: `${Math.min(c, p)}%`, width: `${Math.abs(c - p)}%`, background: deal ? 'var(--sage)' : 'var(--danger)' }} />
        <span className="tick c" style={{ left: `${c}%` }} />
        <span className="tick p" style={{ left: `${p}%` }} />
        {deal && <span className="tick m" style={{ left: `${mid}%` }} />}
      </div>
      <p className={`note ${deal ? 'good' : 'warn'}`} aria-live="polite">
        {deal ? <>{labels.deal} <strong>{mid}%</strong> (${mid * 10} of $1,000)</> : labels.noDeal}
      </p>
    </div>
  )
}

/* ------------------------------------------------------------------ 164 escrows, one resolver each */

export function EscrowDots({ n, caption }: { n: number; caption: string }) {
  const { ref, seen } = useSeen<HTMLDivElement>(0.2)
  return (
    <figure className="dots-fig" ref={ref} style={{ margin: 0 }}>
      <div className={`dotgrid${seen ? ' in' : ''}`} role="img" aria-label={caption}>
        {Array.from({ length: n }, (_, k) => <span key={k} style={{ transitionDelay: `${Math.min(k * 6, 900)}ms` }}><i /></span>)}
      </div>
      <figcaption className="small muted" style={{ marginTop: 12 }}>{caption}</figcaption>
    </figure>
  )
}
