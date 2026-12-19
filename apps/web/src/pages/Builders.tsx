import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { config, NETS } from '../config'
import { Address } from '../components/Address'
import { API_URL } from '../config'
import { keepPanelToken, listPanels, myPanelTokens, publishPanel, unpublishPanel, type PublishedPanel } from '../lib/api'
import { getEscrow, isContractId } from '../lib/chain'
import { useT } from '../lib/i18n'
import {
  checkPanel, conflicts, decodePanel, encodePanel, fromJson, loadPanels, majority, parseMembers, storePanels, toJson,
  type PanelProblem, type SavedPanel,
} from '../lib/panels'

export function BuildersPage() {
  const { t, lang } = useT()
  const es = lang === 'es'
  const [panel, setPanel] = useState(3)
  const [quorum, setQuorum] = useState(2)
  const [evDays, setEvDays] = useState(3)
  const [voteDays, setVoteDays] = useState(7)
  const [def, setDef] = useState(50)
  const [copied, setCopied] = useState('')
  const [membersText, setMembersText] = useState('')
  const [name, setName] = useState('')
  const [saved, setSaved] = useState<SavedPanel[]>(loadPanels)
  const [params, setParams] = useSearchParams()
  const [incoming, setIncoming] = useState<SavedPanel | null>(null)
  const [escrowId, setEscrowId] = useState('')
  const [check, setCheck] = useState<{ busy?: boolean; msg?: string; bad?: boolean } | null>(null)
  const [published, setPublished] = useState<PublishedPanel[] | null>(null)
  const [pubMsg, setPubMsg] = useState<{ msg: string; bad?: boolean } | null>(null)
  const [tokens, setTokens] = useState(myPanelTokens)
  useEffect(() => { if (API_URL) listPanels().then(setPublished).catch(() => setPublished(null)) }, [])
  const publish = async () => {
    setPubMsg(null)
    try {
      const r = await publishPanel(current)
      keepPanelToken(r.id, r.deleteToken); setTokens(myPanelTokens())
      setPublished(await listPanels())
      setPubMsg({ msg: es ? 'Publicado. Cualquier plataforma puede usarlo desde la lista de abajo.' : 'Published. Any platform can use it from the list below.' })
    } catch (e) { setPubMsg({ msg: (e as Error).message, bad: true }) }
  }
  const unpublish = async (id: string) => {
    try {
      await unpublishPanel(id, tokens[id]); keepPanelToken(id, null); setTokens(myPanelTokens())
      setPublished(await listPanels())
    } catch (e) { setPubMsg({ msg: (e as Error).message, bad: true }) }
  }

  const members = useMemo(() => parseMembers(membersText), [membersText])
  const real = members.length > 0
  const size = real ? members.length : panel
  const current: SavedPanel = { name: name.trim(), members, quorum, evidenceDays: evDays, voteDays: voteDays, defaultToProvider: def }
  const problems = real ? checkPanel(current) : []

  const load = (p: SavedPanel) => {
    setName(p.name); setMembersText(p.members.join('\n')); setPanel(p.members.length)
    setQuorum(p.quorum); setEvDays(p.evidenceDays); setVoteDays(p.voteDays); setDef(p.defaultToProvider); setCheck(null)
  }
  // A panel shared as a link: /builders?panel=…
  useEffect(() => {
    const code = params.get('panel')
    if (!code) return
    const p = decodePanel(code)
    setIncoming(p)
    if (p) load(p)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // Keep the quorum a strict majority whenever the panel size changes.
  useEffect(() => {
    if (quorum * 2 <= size || quorum > size) setQuorum(majority(size))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size])

  const save = (p: SavedPanel) => {
    const next = [...saved.filter((x) => x.name !== p.name), p]
    setSaved(next); storePanels(next)
  }
  const remove = (n: string) => { const next = saved.filter((x) => x.name !== n); setSaved(next); storePanels(next) }
  const shareLink = (p: SavedPanel) => `${location.origin}${location.pathname}#/builders?panel=${encodePanel(p)}`
  const download = (p: SavedPanel) => {
    const url = URL.createObjectURL(new Blob([toJson(p)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url; a.download = `${p.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'panel'}.laudo-panel.json`; a.click()
    URL.revokeObjectURL(url)
  }
  const importFile = async (f: File | undefined) => {
    if (!f) return
    const p = fromJson(await f.text())
    if (p) { load(p); save(p) } else setCheck({ msg: es ? 'Ese archivo no es un panel válido.' : 'That file isn’t a valid panel.', bad: true })
  }
  const checkEscrow = async () => {
    setCheck({ busy: true })
    try {
      const e = await getEscrow('testnet', escrowId.trim())
      const hit = conflicts(members, e, NETS.testnet.laudoId)
      setCheck(hit.length
        ? { bad: true, msg: (es ? 'Estos miembros ya están en el escrow, así que Laudo rechazaría los términos: ' : 'These members are already on the escrow, so Laudo would refuse the terms: ') + hit.map((h) => `${h.slice(0, 6)}…${h.slice(-4)}`).join(', ') }
        : { msg: es ? `Ningún miembro del panel está en «${e.title || 'este escrow'}». Puedes registrar estos términos.` : `No panel member is on “${e.title || 'this escrow'}”. You can register these terms.` })
    } catch {
      setCheck({ bad: true, msg: es ? 'No se pudo leer ese escrow en testnet.' : 'Couldn’t read that escrow on testnet.' })
    }
  }
  const say = (p: PanelProblem) => {
    switch (p.code) {
      case 'name': return es ? 'Ponle un nombre al panel (hasta 60 caracteres).' : 'Give the panel a name (up to 60 characters).'
      case 'size': return es ? 'Un panel tiene de 1 a 9 miembros.' : 'A panel has 1 to 9 members.'
      case 'address': return (es ? 'No es una dirección de Stellar: ' : 'Not a Stellar address: ') + p.member.slice(0, 12)
      case 'duplicate': return (es ? 'Repetida: ' : 'Listed twice: ') + p.member.slice(0, 12)
      case 'quorum': return es ? 'El quórum debe ser mayoría estricta.' : 'The quorum must be a strict majority.'
      case 'days': return es ? 'Los plazos van de 1 a 90 días.' : 'Windows run from 1 to 90 days.'
      case 'split': return es ? 'El reparto por defecto va de 0 a 100 %.' : 'The default split runs from 0 to 100%.'
    }
  }

  const step1 = `// 1. Create the escrow with Laudo as its only dispute resolver.
//    Everything else in your Trustless Work flow stays the same.
const LAUDO = '${config.laudoId}' // testnet

roles: {
  approver: client,
  serviceProvider: freelancer,
  platformAddress: platform,
  releaseSigner: client,
  disputeResolver: LAUDO,   // <- the only change
  receiver: freelancer,
}`

  const panelList = (real ? members.map((m) => `    '${m}',`) : Array.from({ length: panel }, (_, i) => `    'G…PANEL${i + 1}',`)).join('\n')
  const step2 = `// 2. Register the dispute terms BEFORE the escrow is funded. The escrow's admin
//    and every party sign, so nobody has a panel imposed on them. Terms can't change afterwards.
import { Client } from '@laudo/client'

const laudo = new Client({ contractId: LAUDO, rpcUrl, networkPassphrase, publicKey: admin })
const tx = await laudo.register({
  escrow: escrowId,
  terms: {
    kind: { tag: 'SingleMain', values: undefined }, // or SingleDevelop, MultiMain, MultiDevelop
    panel: [
${panelList}
    ],
    quorum: ${quorum},
    evidence_secs: ${evDays * 86400}n,  // ${evDays} days to file evidence
    vote_secs: ${voteDays * 86400}n,     // then ${voteDays} days to vote
    // If nobody acts: ${def}% to the freelancer, ${100 - def}% to the client.
    default_split: new Map([[client, ${(100 - def) * 100}], [freelancer, ${def * 100}]]), // sort keys by address
  },
})
await tx.signAuthEntries(/* client, freelancer */)
await tx.signAndSend()`

  const step3 = `// 3. When someone disputes on Trustless Work, anyone opens the case.
await (await laudo.open_case({ escrow: escrowId, milestone: 0 })).signAndSend()
// From here: sealed offers, evidence, panel votes, and execute(), which anyone can call.`

  const copy = (k: string, s: string) => { void navigator.clipboard?.writeText(s); setCopied(k); setTimeout(() => setCopied(''), 1500) }

  return (
    <div className="wrap" style={{ padding: '56px 24px 80px' }}>
      <h1>{t('builders.h1')}</h1>
      <p className="lede" style={{ margin: '16px 0 12px' }}>{t('builders.lede')}</p>
      <p className="small muted">Laudo, testnet: <Address a={NETS.testnet.laudoId} full /></p>
      {params.get('panel') && (
        <div className="note" role="status" style={{ marginTop: 20 }}>
          {incoming
            ? <>{es ? 'Alguien compartió un panel contigo: ' : 'Someone shared a panel with you: '}<strong>{incoming.name}</strong> ({incoming.members.length} {es ? 'miembros, quórum' : 'members, quorum'} {incoming.quorum}).{' '}
                {saved.some((p) => p.name === incoming.name)
                  ? <span className="muted">{es ? 'Guardado en este navegador.' : 'Saved in this browser.'}</span>
                  : <button type="button" className="btn small" onClick={() => save(incoming)}>{es ? 'Guardarlo en este navegador' : 'Save it in this browser'}</button>}
              </>
            : <>{es ? 'Ese enlace de panel no es válido.' : 'That panel link isn’t valid.'} <button type="button" className="btn quiet small" onClick={() => setParams({})}>{es ? 'Cerrar' : 'Dismiss'}</button></>}
        </div>
      )}

      <div className="try-grid" style={{ gridTemplateColumns: '300px 1fr', marginTop: 40 }}>
        <aside className="panel flat stack" style={{ ['--gap' as string]: '16px' }}>
          <h3>{es ? 'Tu panel' : 'Your panel'}</h3>
          {saved.length > 0 && (
            <label>{es ? 'Paneles guardados' : 'Saved panels'}
              <select value={saved.some((p) => p.name === name) ? name : ''} onChange={(e) => { const p = saved.find((x) => x.name === e.target.value); if (p) load(p) }}>
                <option value="">{es ? 'Elige uno…' : 'Choose one…'}</option>
                {saved.map((p) => <option key={p.name} value={p.name}>{p.name} ({p.members.length})</option>)}
              </select>
            </label>
          )}
          <label>{es ? 'Direcciones del panel, una por línea' : 'Panel addresses, one per line'}
            <textarea rows={4} className="mono small" value={membersText} placeholder="G…" spellCheck={false} onChange={(e) => setMembersText(e.target.value)} />
          </label>
          {!real && <label>{es ? 'Miembros del panel' : 'Panel members'}: {panel}
            <input type="range" min={1} max={9} value={panel} onChange={(e) => setPanel(Number(e.target.value))} />
          </label>}
          <label>{es ? 'Quórum' : 'Quorum'}: {quorum} / {size}
            <input type="range" min={majority(size)} max={size} value={quorum} onChange={(e) => setQuorum(Number(e.target.value))} />
          </label>
          <label>{es ? 'Días para pruebas' : 'Days for evidence'}: {evDays}
            <input type="range" min={1} max={30} value={evDays} onChange={(e) => setEvDays(Number(e.target.value))} />
          </label>
          <label>{es ? 'Días para votar' : 'Days to vote'}: {voteDays}
            <input type="range" min={1} max={30} value={voteDays} onChange={(e) => setVoteDays(Number(e.target.value))} />
          </label>
          <label>{es ? 'Si nadie actúa, al freelancer' : 'If nobody acts, to the freelancer'}: {def}%
            <input type="range" min={0} max={100} step={5} value={def} onChange={(e) => setDef(Number(e.target.value))} />
          </label>
          {real && (
            <div className="stack" style={{ ['--gap' as string]: '10px' }}>
              <label>{es ? 'Nombre del panel' : 'Panel name'}
                <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={es ? 'p. ej. Disputas de diseño' : 'e.g. Design disputes'} />
              </label>
              {problems.length > 0 && <ul className="small" style={{ color: 'var(--warn, #E8A87C)', margin: 0, paddingLeft: 18 }}>{problems.map((p, i) => <li key={i}>{say(p)}</li>)}</ul>}
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn small" disabled={problems.length > 0} onClick={() => save(current)}>{es ? 'Guardar panel' : 'Save panel'}</button>
                <button type="button" className="btn ghost small" disabled={problems.length > 0} onClick={() => copy('link', shareLink(current))}>{copied === 'link' ? (es ? 'Enlace copiado' : 'Link copied') : (es ? 'Copiar enlace para compartir' : 'Copy share link')}</button>
                <button type="button" className="btn ghost small" disabled={problems.length > 0} onClick={() => download(current)}>{es ? 'Descargar' : 'Download'}</button>
                {saved.some((p) => p.name === name) && <button type="button" className="btn quiet small" onClick={() => remove(name)}>{es ? 'Borrar' : 'Delete'}</button>}
                {API_URL && published && <button type="button" className="btn ghost small" disabled={problems.length > 0} onClick={() => void publish()}>{es ? 'Publicar en la lista pública' : 'Publish to the public list'}</button>}
              </div>
              {pubMsg && <p className="small" role="status" style={{ color: pubMsg.bad ? 'var(--warn, #E8A87C)' : 'var(--sage)' }}>{pubMsg.msg}</p>}
            </div>
          )}
          <label className="small muted">{es ? 'Importar un archivo de panel' : 'Import a panel file'}
            <input type="file" accept=".json,application/json" onChange={(e) => void importFile(e.target.files?.[0])} />
          </label>
          {real && problems.length === 0 && (
            <div className="stack" style={{ ['--gap' as string]: '8px' }}>
              <label>{es ? 'Revisar contra un escrow de testnet' : 'Check against a testnet escrow'}
                <input className="mono small" value={escrowId} placeholder="C…" spellCheck={false} onChange={(e) => { setEscrowId(e.target.value); setCheck(null) }} />
              </label>
              <button type="button" className="btn ghost small" disabled={!isContractId(escrowId) || check?.busy} onClick={() => void checkEscrow()}>
                {check?.busy ? <span className="spin" /> : null} {es ? 'Buscar conflictos' : 'Look for conflicts'}
              </button>
            </div>
          )}
          {check?.msg && <p className="small" role="status" style={{ color: check.bad ? 'var(--warn, #E8A87C)' : 'var(--sage)' }}>{check.msg}</p>}
        </aside>
        <div className="stack" style={{ ['--gap' as string]: '20px' }}>
          <Code s={step1} copied={copied === '1'} onCopy={() => copy('1', step1)} es={es} />
          <Code s={step2} copied={copied === '2'} onCopy={() => copy('2', step2)} es={es} />
          <Code s={step3} copied={copied === '3'} onCopy={() => copy('3', step3)} es={es} />
          {published && (
            <section className="panel flat" style={{ marginTop: 8 }}>
              <h3 style={{ marginBottom: 6 }}>{es ? 'Paneles publicados' : 'Published panels'}</h3>
              <p className="small muted" style={{ marginBottom: 12 }}>
                {es ? 'Paneles que otras plataformas publicaron para reutilizar. Elige uno para cargar sus miembros y términos aquí; nada se firma hasta que registras los términos.' : 'Panels other platforms published to reuse. Pick one to load its members and terms here; nothing is signed until you register the terms.'}
              </p>
              {published.length === 0 ? <p className="small muted">{es ? 'Aún no hay ninguno. Guarda un panel y publícalo.' : 'None yet. Save a panel and publish it.'}</p> : (
                <table>
                  <thead><tr><th>{es ? 'Panel' : 'Panel'}</th><th>{es ? 'Miembros' : 'Members'}</th><th>{es ? 'Quórum' : 'Quorum'}</th><th>{es ? 'Plazos' : 'Windows'}</th><th></th></tr></thead>
                  <tbody>
                    {published.slice(0, 30).map((p) => (
                      <tr key={p.id}>
                        <td>{p.name}</td>
                        <td className="small">{p.members.length}</td>
                        <td className="small">{p.quorum} / {p.members.length}</td>
                        <td className="small">{p.evidenceDays} + {p.voteDays} {es ? 'días' : 'days'}</td>
                        <td className="small" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <button type="button" className="btn quiet small" onClick={() => load(p)}>{es ? 'Usar' : 'Use'}</button>
                          {tokens[p.id] && <> <button type="button" className="btn quiet small" onClick={() => void unpublish(p.id)}>{es ? 'Retirar' : 'Unpublish'}</button></>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}
          <p className="small muted">
            {es
              ? 'Los paneles guardados viven en este navegador. Compártelos como enlace o archivo para que otra plataforma use el mismo panel; nada se publica en la cadena hasta que registras los términos.'
              : 'Saved panels live in this browser. Share one as a link or a file so another platform can use the same panel; nothing goes on chain until you register the terms.'}
          </p>
          <p className="note small">
            {es
              ? 'Laudo funciona con las cuatro versiones de escrow v2 de Trustless Work: single-release y multi-release, de mainnet y develop.'
              : 'Laudo works with all four Trustless Work v2 escrow builds: single- and multi-release, mainnet and develop.'}
          </p>
        </div>
      </div>
    </div>
  )
}

function Code({ s, copied, onCopy, es }: { s: string; copied: boolean; onCopy: () => void; es: boolean }) {
  return (
    <div style={{ position: 'relative' }}>
      <pre className="code"><code>{s}</code></pre>
      <button className="btn quiet small" style={{ position: 'absolute', top: 10, right: 10 }} onClick={onCopy}>{copied ? (es ? 'Copiado' : 'Copied') : (es ? 'Copiar' : 'Copy')}</button>
    </div>
  )
}
