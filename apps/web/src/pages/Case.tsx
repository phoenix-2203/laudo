import { Buffer } from 'buffer'
import { useState, type ReactElement } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Accord } from '../components/Accord'
import { LocalValue } from '../components/LocalValue'
import { Address } from '../components/Address'
import { CheckForm } from '../components/CheckForm'
import { SignIn } from '../components/SignIn'
import { NETS, isKnownBuild, type Net } from '../config'
import {
  getEscrow, getLaudoState, isContractId, offerSeal, quorumSplit, stageOf, tokenSymbol,
  type EscrowView, type LaudoState, type Stage,
} from '../lib/chain'
import { explain } from '../lib/errors'
import { amount, pct, until, when } from '../lib/format'
import { useT } from '../lib/i18n'
import { sortedByAddress } from '../lib/maps'
import { useAsync } from '../lib/useAsync'
import { useWallet } from '../lib/useWallet'

function roleOf(e: EscrowView, a: string, laudo: string, lang: string): string {
  const es = lang === 'es'
  if (a === laudo) return 'Laudo'
  if (e.approvers.includes(a)) return es ? 'Cliente' : 'Client'
  if (e.serviceProviders.includes(a)) return 'Freelancer'
  if (a === e.receiver) return es ? 'Receptor' : 'Receiver'
  if (a === e.platform) return es ? 'Plataforma' : 'Platform'
  if (a === e.admin) return 'Admin'
  return es ? 'Parte' : 'Party'
}

export function CheckPage() {
  const { t } = useT()
  return (
    <div className="wrap" style={{ padding: '56px 24px 80px', maxWidth: 760 }}>
      <h1>{t('check.h2')}</h1>
      <p className="lede" style={{ margin: '16px 0 32px' }}>{t('check.lede')}</p>
      <CheckForm />
    </div>
  )
}

export function CasePage() {
  const { net: netParam = 'testnet', escrow = '', milestone: mParam } = useParams()
  const net = (netParam === 'mainnet' ? 'mainnet' : 'testnet') as Net
  const { t, lang } = useT()
  const laudoId = NETS[net].laudoId
  const [m, setM] = useState(Number(mParam ?? 0))
  const q = useAsync(async () => {
    if (!isContractId(escrow)) throw new Error(t('check.bad'))
    const e = await getEscrow(net, escrow)
    const [s, sym] = await Promise.all([getLaudoState(net, escrow, m, laudoId), tokenSymbol(net, e.token)])
    return { e, s, sym }
  }, [net, escrow, m])

  if (q.loading && !q.data) return <div className="wrap" style={{ padding: '72px 24px' }}><p className="muted"><span className="spin" /> {t('case.loading')}</p></div>
  if (q.error || !q.data) {
    return (
      <div className="wrap stack" style={{ padding: '72px 24px', maxWidth: 760 }}>
        <h2>{t('case.notFound')} {t(`net.${net}`)}.</h2>
        <p className="muted mono small">{String((q.error as Error)?.message ?? q.error).slice(0, 200)}</p>
        <CheckForm initial={escrow} initialNet={net} />
      </div>
    )
  }

  const { e, s, sym } = q.data
  const es = lang === 'es'
  const reg = s.registration
  const c = s.case
  const laudoOnly = !!laudoId && e.resolvers.length === 1 && e.resolvers[0] === laudoId
  const stage = stageOf(e.multi ? { disputed: !!e.milestones[m]?.disputed, resolved: !!e.milestones[m]?.resolved } : e, s)
  const names = (a: string) => roleOf(e, a, laudoId, lang)

  return (
    <div className="wrap" style={{ padding: '48px 24px 80px' }}>
      <div className="spread">
        <div>
          <p className="muted small">{t('case.h1')} · Trustless Work {e.version}{e.multi ? (es ? ', varios hitos' : ', multi-release') : ''} · {t(`net.${net}`)}</p>
          <h1 style={{ marginTop: 8 }}>{e.title || e.engagementId || (es ? 'Escrow sin título' : 'Untitled escrow')}</h1>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="count" style={{ fontSize: '2.4rem' }}>{amount(e.balance)} {sym}</div>
          <div className="muted small">{es ? 'en el escrow ahora' : 'held now'}</div>
        </div>
      </div>

      <div className={`note ${laudoOnly ? 'good' : e.resolvers.length === 1 ? 'bad' : 'warn'}`} style={{ margin: '28px 0' }}>
        {laudoOnly ? t('case.laudo') : e.resolvers.length === 1 ? t('case.single') : t('case.notLaudo')}
        {!laudoOnly && (
          <div className="small" style={{ marginTop: 6 }}>
            {t('case.resolvers')}: {e.resolvers.map((r) => <span key={r} style={{ marginRight: 10 }}><Address a={r} net={net} /> ({names(r)})</span>)}
          </div>
        )}
      </div>

      {reg && !isKnownBuild(e.wasm) && (
        <div className="note bad" role="alert" style={{ margin: '-12px 0 28px' }}>
          {es
            ? 'Este escrow no ejecuta una versión de Trustless Work que Laudo conozca, así que su título, roles y montos no están verificados.'
            : 'This escrow does not run a Trustless Work build Laudo knows, so its title, roles and amounts are not verified.'}
          {e.wasm && <div className="small mono" style={{ marginTop: 6 }}>wasm {e.wasm.slice(0, 16)}…</div>}
        </div>
      )}

      {e.multi && e.milestones.length > 1 && (
        <div className="seg" role="group" aria-label="Milestone" style={{ marginBottom: 24 }}>
          {e.milestones.map((x) => (
            <button key={x.index} aria-pressed={m === x.index} onClick={() => setM(x.index)}>
              {es ? 'Hito' : 'Milestone'} {x.index + 1}{x.disputed && !x.resolved ? ' •' : ''}
            </button>
          ))}
        </div>
      )}

      <div className="try-grid" style={{ gridTemplateColumns: '1fr 380px' }}>
        <div className="stack" style={{ ['--gap' as string]: '40px' }}>
          {c && (
            <section>
              <div className="spread" style={{ marginBottom: 16 }}>
                <h2>{t('case.timeline')}</h2>
                {c.outcome !== 'Open' && <Link to={`/award/${net}/${escrow}/${m}`} className="btn small">{t('case.award')}</Link>}
              </div>
              <Timeline s={s} stage={stage} />
              {c.outcome !== 'Open' && (
                <div style={{ marginTop: 20 }}>
                  <Accord providerBps={shareBps(c.paid, c.provider)} client={c.paid.get(c.client) ?? 0n} provider={c.paid.get(c.provider) ?? 0n} symbol={sym}
                    clientLabel={names(c.client)} providerLabel={names(c.provider)} />
                </div>
              )}
            </section>
          )}

          {c && s.evidence.length > 0 && (
            <section>
              <h3 style={{ marginBottom: 12 }}>{t('case.evidence')}</h3>
              <table>
                <thead><tr><th>{es ? 'Quién' : 'Who'}</th><th>{es ? 'Enlace' : 'Link'}</th><th>SHA-256</th><th>{es ? 'Cuándo' : 'When'}</th></tr></thead>
                <tbody>
                  {s.evidence.map((x, i) => (
                    <tr key={i}>
                      <td>{names(x.party)}</td>
                      <td style={{ overflowWrap: 'anywhere' }}>{/^https?:\/\//.test(x.uri) ? <a href={x.uri} target="_blank" rel="noreferrer nofollow">{x.uri}</a> : <span className="mono">{x.uri}</span>}</td>
                      <td className="mono small" title={x.sha256}>{x.sha256.slice(0, 10)}…</td>
                      <td className="small">{when(x.filedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {c && s.votes.length > 0 && (
            <section>
              <h3 style={{ marginBottom: 12 }}>{t('case.votes')}</h3>
              <div className="stack" style={{ ['--gap' as string]: '14px' }}>
                {s.votes.map((v) => (
                  <div key={v.member}>
                    <div className="spread small"><span><Address a={v.member} net={net} /></span><span className="muted">{pct(v.split.get(c.provider) ?? 0)} {es ? 'al freelancer' : 'to the freelancer'} · {when(v.castAt)}</span></div>
                    <div style={{ marginTop: 6 }}><Accord small providerBps={v.split.get(c.provider) ?? 0} /></div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section>
            <h3 style={{ marginBottom: 12 }}>{es ? 'Roles' : 'Roles'}</h3>
            <dl className="facts">
              {e.approvers.map((a) => <Fact key={`a${a}`} k={es ? 'Cliente (aprueba)' : 'Client (approver)'} a={a} net={net} />)}
              {e.serviceProviders.map((a) => <Fact key={`s${a}`} k="Freelancer" a={a} net={net} />)}
              {e.receiver && <Fact k={es ? 'Receptor' : 'Receiver'} a={e.receiver} net={net} />}
              <Fact k={es ? 'Plataforma' : 'Platform'} a={e.platform} net={net} />
              <Fact k="Admin" a={e.admin} net={net} />
              <dt>{es ? 'Monto' : 'Amount'}</dt><dd>{amount(e.amount)} {sym}</dd>
              <dt>{es ? 'Valor hoy' : 'Worth today'}</dt><dd><LocalValue net={net} symbol={sym} units={e.amount} lang={lang} /></dd>
              {e.reason && (<><dt>{es ? 'Motivo de la disputa' : 'Dispute reason'}</dt><dd>“{e.reason}”</dd></>)}
            </dl>
          </section>
        </div>

        <aside className="stack" style={{ ['--gap' as string]: '24px' }}>
          {reg ? (
            <div className="panel">
              <h3 style={{ marginBottom: 14 }}>{t('case.terms')}</h3>
              <dl className="facts small">
                <dt>{t('case.panel')}</dt><dd>{reg.panel.map((p) => <div key={p}><Address a={p} net={net} /></div>)}</dd>
                <dt>{t('case.quorum')}</dt><dd>{reg.quorum} / {reg.panel.length}</dd>
                <dt>{t('case.windows')}</dt><dd>{dur(reg.evidenceSecs, lang)} + {dur(reg.voteSecs, lang)}</dd>
                <dt>{t('case.default')}</dt>
                <dd>{[...reg.defaultSplit].filter(([, b]) => b > 0).map(([a, b]) => `${names(a)} ${pct(b)}`).join(', ')}</dd>
              </dl>
            </div>
          ) : laudoOnly ? (
            <p className="note warn">{t('case.noTerms')}</p>
          ) : null}
          {net === 'testnet' && laudoOnly && reg && <Actions e={e} s={s} stage={stage} m={m} onDone={q.reload} />}
        </aside>
      </div>
    </div>
  )
}

function Fact({ k, a, net }: { k: string; a: string; net: Net }) {
  return (<><dt>{k}</dt><dd><Address a={a} net={net} /></dd></>)
}

const shareBps = (paid: Map<string, bigint>, who: string) => {
  const tot = [...paid.values()].reduce((x, y) => x + y, 0n)
  return tot ? Number(((paid.get(who) ?? 0n) * 10_000n) / tot) : 0
}

function dur(secs: number, lang: string) {
  const es = lang === 'es'
  if (secs % 86400 === 0) return `${secs / 86400} ${es ? 'd' : 'd'}`
  if (secs % 3600 === 0) return `${secs / 3600} h`
  if (secs % 60 === 0) return `${secs / 60} min`
  return `${secs} s`
}

function Timeline({ s, stage }: { s: LaudoState; stage: Stage }) {
  const { lang } = useT()
  const es = lang === 'es'
  const c = s.case!
  const order: Stage[] = ['evidence', 'voting', 'closed']
  const at = stage === 'overdue' ? 2 : order.indexOf(stage)
  const cls = (i: number) => (c.outcome !== 'Open' || i < at ? 'done' : i === at ? 'now' : '')
  return (
    <ol className="timeline">
      <li className="done"><div className="t">{es ? 'Caso abierto' : 'Case opened'}</div><div className="d">{when(c.openedAt)}</div></li>
      <li className={cls(0)}><div className="t">{es ? 'Pruebas' : 'Evidence'}</div><div className="d">{es ? 'hasta' : 'until'} {when(c.evidenceDeadline)} ({until(c.evidenceDeadline)})</div></li>
      <li className={cls(1)}><div className="t">{es ? 'Votación del panel' : 'Panel vote'}</div><div className="d">{es ? 'hasta' : 'until'} {when(c.voteDeadline)} ({until(c.voteDeadline)})</div></li>
      <li className={cls(2)}>
        <div className="t">{c.outcome === 'Open' ? (es ? 'Pago' : 'Payout') : c.outcome === 'Settled' ? (es ? 'Acuerdo' : 'Settled') : c.outcome === 'PanelDecision' ? (es ? 'Decisión del panel' : 'Panel decision') : (es ? 'Reparto por defecto' : 'Default split')}</div>
        <div className="d">{stage === 'overdue' ? (es ? 'Vencido: cualquiera puede ejecutarlo' : 'Overdue: anyone can execute it') : ''}</div>
      </li>
    </ol>
  )
}

/** What the signed-in wallet can do now. Salts for sealed offers stay in this browser. */
function Actions({ e, s, stage, m, onDone }: { e: EscrowView; s: LaudoState; stage: Stage; m: number; onDone: () => void }) {
  const w = useWallet()
  const { t, lang } = useT()
  const es = lang === 'es'
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [bps, setBps] = useState(5000)
  const [uri, setUri] = useState('')
  const [, setSaltTick] = useState(0)
  const [backupErr, setBackupErr] = useState('')
  const reg = s.registration!
  const c = s.case
  const me = w.address

  if (!me) return <div className="panel"><h3 style={{ marginBottom: 12 }}>{t('case.actions')}</h3><p className="muted small" style={{ marginBottom: 14 }}>{t('case.connect')}</p><SignIn /></div>

  const act = (label: string, build: () => Promise<any>) => async () => {
    setErr(''); setBusy(label)
    try {
      const tx = await build()
      await w.send(tx)
      onDone()
    } catch (x) {
      setErr(explain(x))
    } finally {
      setBusy('')
    }
  }
  const L = () => w.laudo()
  const saltKey = (round: number) => `laudo.salt.${e.id}.${m}.${round}.${me}`
  const isParty = reg.parties.includes(me)
  const isSide = !!c && (me === c.client || me === c.provider)
  const isPanel = reg.panel.includes(me)
  const voted = s.votes.some((v) => v.member === me)
  const held = c?.held.get(me) ?? 0n
  const quorum = quorumSplit(reg, s.votes)
  const round = s.offers?.round ?? 0
  const mySealed = c && s.offers && (me === c.client ? s.offers.clientSealed : s.offers.providerSealed)
  const bothSealed = s.offers?.clientSealed && s.offers?.providerSealed
  const myRevealed = c && s.offers && (me === c.client ? s.offers.clientBps != null : s.offers.providerBps != null)

  const items: ReactElement[] = []
  if (!c && (stage === 'disputed')) {
    items.push(<button key="open" className="btn" disabled={!!busy} onClick={act('open', async () => (await L()).open_case({ escrow: e.id, milestone: m }))}>{es ? 'Abrir el caso' : 'Open the case'}</button>)
  }
  if (c && c.outcome === 'Open' && isSide && stage === 'evidence') {
    const myShare = me === c.provider
    if (!mySealed) {
      items.push(
        <div key="seal" className="slider">
          <label htmlFor="offer">{myShare ? (es ? 'Lo mínimo que aceptas' : 'The least you’ll accept') : (es ? 'Lo máximo que darías al freelancer' : 'The most you’d give the freelancer')}</label>
          <div className="count" style={{ fontSize: '2rem' }}>{pct(bps)}</div>
          <input id="offer" type="range" min={0} max={10000} step={100} value={bps} onChange={(x) => setBps(Number(x.target.value))} />
          <button className="btn" disabled={!!busy} onClick={act('seal', async () => {
            const salt = crypto.getRandomValues(new Uint8Array(32))
            localStorage.setItem(saltKey(round), JSON.stringify({ bps, salt: Buffer.from(salt).toString('hex') }))
            return (await L()).seal_offer({ escrow: e.id, milestone: m, party: me, seal: Buffer.from(await offerSeal(round, bps, salt)) })
          })}>{es ? 'Sellar oferta' : 'Seal my offer'}</button>
        </div>,
      )
    } else if (!myRevealed && localStorage.getItem(saltKey(round)) && !bothSealed) {
      items.push(<OfferBackup key="backup" data={{ escrow: e.id, milestone: m, round, party: me, ...JSON.parse(localStorage.getItem(saltKey(round))!) }} es={es} />)
      items.push(<p key="wait" className="muted small">{es ? 'Esperando a la otra parte.' : 'Waiting for the other side.'}</p>)
    } else if (bothSealed && !myRevealed) {
      const saved = localStorage.getItem(saltKey(round))
      items.push(saved
        ? <button key="reveal" className="btn" disabled={!!busy} onClick={act('reveal', async () => {
            const v = JSON.parse(saved) as { bps: number; salt: string }
            return (await L()).reveal_offer({ escrow: e.id, milestone: m, party: me, bps: v.bps, salt: Buffer.from(v.salt, 'hex') })
          })}>{es ? 'Revelar mi oferta' : 'Reveal my offer'}</button>
        : (
          <div key="nosalt" className="stack" style={{ ['--gap' as string]: '8px' }}>
            <p className="note warn small">{es ? 'La clave de tu oferta sellada no está en este navegador. Si guardaste una copia, cárgala aquí.' : 'Your sealed offer’s key isn’t in this browser. If you saved a backup, load it here.'}</p>
            <label className="small">{es ? 'Copia de tu oferta (.json)' : 'Your offer backup (.json)'}
              <input type="file" accept=".json,application/json" onChange={async (x) => {
                setBackupErr('')
                const f = x.target.files?.[0]
                if (!f) return
                try {
                  const v = JSON.parse(await f.text())
                  if (v.escrow !== e.id || v.milestone !== m || v.round !== round || v.party !== me || !/^[0-9a-f]{64}$/.test(v.salt) || !Number.isInteger(v.bps)) throw new Error('mismatch')
                  localStorage.setItem(saltKey(round), JSON.stringify({ bps: v.bps, salt: v.salt }))
                  setSaltTick((n) => n + 1)
                } catch {
                  setBackupErr(es ? 'Ese archivo no es la copia de tu oferta para este caso, ronda y billetera.' : 'That file isn’t your offer backup for this case, round and wallet.')
                }
              }} />
            </label>
            {backupErr && <p className="error small" role="alert">{backupErr}</p>}
          </div>
        ))
    } else {
      items.push(<p key="wait" className="muted small">{es ? 'Esperando a la otra parte.' : 'Waiting for the other side.'}</p>)
    }
  }
  if (c && c.outcome === 'Open' && isParty && stage === 'evidence') {
    items.push(
      <div key="ev" className="stack" style={{ ['--gap' as string]: '8px' }}>
        <label>{t('try.evidence')}<input value={uri} maxLength={200} onChange={(x) => setUri(x.target.value)} placeholder="https://…" /></label>
        <button className="btn quiet" disabled={!!busy || !uri.trim()} onClick={act('file', async () => {
          const sha = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(uri.trim())))
          return (await L()).file_evidence({ escrow: e.id, milestone: m, party: me, uri: uri.trim(), sha256: Buffer.from(sha) })
        })}>{t('try.file')}</button>
      </div>,
    )
  }
  if (c && c.outcome === 'Open' && isPanel && !voted && stage === 'voting') {
    items.push(
      <div key="vote" className="slider">
        <label htmlFor="vote">{es ? 'Parte para el freelancer' : 'Freelancer’s share'}</label>
        <div className="count" style={{ fontSize: '2rem' }}>{pct(bps)}</div>
        <input id="vote" type="range" min={0} max={10000} step={500} value={bps} onChange={(x) => setBps(Number(x.target.value))} />
        <Accord small providerBps={bps} />
        <button className="btn" disabled={!!busy} onClick={act('vote', async () => (await L()).vote({
          escrow: e.id, milestone: m, member: me, reason_uri: '',
          split: sortedByAddress(new Map([[c.provider, bps], [c.client, 10_000 - bps]].filter(([, b]) => (b as number) > 0) as [string, number][])),
        }))}>{es ? 'Votar' : 'Cast my vote'}</button>
      </div>,
    )
  }
  if (c && c.outcome === 'Open' && (stage === 'overdue' || (stage === 'voting' && quorum))) {
    items.push(<button key="exec" className="btn sage" disabled={!!busy} onClick={act('exec', async () => (await L()).execute({ escrow: e.id, milestone: m }))}>{t('try.execute')}</button>)
  }
  if (held > 0n) {
    items.push(<button key="claim" className="btn" disabled={!!busy} onClick={act('claim', async () => (await L()).claim({ escrow: e.id, milestone: m, to: me }))}>{es ? 'Reclamar lo retenido' : 'Claim what Laudo holds for you'} ({amount(held)})</button>)
  }

  return (
    <div className="panel stack" style={{ ['--gap' as string]: '16px' }}>
      <h3>{t('case.actions')}</h3>
      {items.length ? items : <p className="muted small">{es ? 'Nada por hacer con esta cuenta ahora.' : 'Nothing for this account to do right now.'}</p>}
      {busy && <p className="muted small"><span className="spin" /> {t('common.loading')}</p>}
      {err && <p className="error small" role="alert">{err}</p>}
    </div>
  )
}

/** Download the secret half of a sealed offer, so it can be revealed from another device. */
function OfferBackup({ data, es }: { data: { escrow: string; milestone: number; round: number; party: string; bps: number; salt: string }; es: boolean }) {
  const save = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ laudoOffer: 1, ...data }, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `laudo-offer-${data.escrow.slice(0, 6)}-round${data.round}.json`
    a.click()
    URL.revokeObjectURL(url)
  }
  return (
    <div className="note small">
      {es
        ? 'Tu oferta está sellada. Para revelarla desde otro dispositivo, guarda una copia: contiene tu cifra, así que no la compartas.'
        : 'Your offer is sealed. To reveal it from another device, save a backup: it holds your number, so don’t share it.'}{' '}
      <button type="button" className="btn ghost small" onClick={save}>{es ? 'Descargar copia de mi oferta' : 'Download my offer backup'}</button>
    </div>
  )
}

