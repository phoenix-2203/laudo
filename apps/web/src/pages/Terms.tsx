import { sortedByAddress } from '../lib/maps'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Address } from '../components/Address'
import { config } from '../config'
import { explain } from '../lib/errors'
import { amount } from '../lib/format'
import { getEscrow, getLaudoState, isValidContractId, laudo, tokenBalance, tokenSymbol, type EscrowView } from '../lib/stellar'
import { useWallet } from '../lib/useWallet'
import { SAMPLE, sampleCase } from '../lib/sample'

const MIN = 60
const MAX = 90 * 86400
const UNITS = { minutes: 60, hours: 3600, days: 86400 } as const
type Unit = keyof typeof UNITS

interface Loaded { escrow: EscrowView; balance: bigint; hasTerms: boolean; symbol: string; sample?: boolean }

function partiesOf(e: EscrowView) {
  return [...new Set([...e.approvers, ...e.serviceProviders, e.receiver])]
}

export function TermsPage() {
  const w = useWallet()
  const [params] = useSearchParams()
  const [id, setId] = useState(params.get('escrow') ?? '')
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [loadErr, setLoadErr] = useState('')
  const [panel, setPanel] = useState<string[]>(['', '', ''])
  const [quorum, setQuorum] = useState(2)
  const [ev, setEv] = useState({ n: 3, unit: 'days' as Unit })
  const [vo, setVo] = useState({ n: 4, unit: 'days' as Unit })
  const [def, setDef] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string; hash?: string } | null>(null)

  async function load(v = id.trim()) {
    setLoadErr(''); setLoaded(null); setMsg(null)
    if (v === 'sample') {
      const escrow = { ...sampleCase('voting').escrow, disputed: false, reason: '', resolvers: [config.laudoId || SAMPLE.laudo] }
      setLoaded({ escrow, balance: 0n, hasTerms: false, symbol: 'USDC', sample: true })
      setDef(partiesOf(escrow).map((_, i) => (i === 0 ? 100 : 0)))
      return
    }
    if (!isValidContractId(v)) { setLoadErr('Enter the escrow’s contract address. It starts with C.'); return }
    try {
      const escrow = await getEscrow(v)
      const [balance, st, symbol] = await Promise.all([tokenBalance(escrow.token, escrow.id), getLaudoState(escrow.id), tokenSymbol(escrow.token)])
      setLoaded({ escrow, balance, hasTerms: !!st.registration, symbol })
      setDef(partiesOf(escrow).map((_, i) => (i === 0 ? 100 : 0)))
    } catch (e) {
      setLoadErr(`Couldn't read an escrow at that address on ${config.network}. (${(e as Error).message.slice(0, 120)})`)
    }
  }

  useEffect(() => { if (params.get('escrow')) load(params.get('escrow')!) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const parties = loaded ? partiesOf(loaded.escrow) : []
  const members = panel.map((p) => p.trim()).filter(Boolean)
  const evSecs = ev.n * UNITS[ev.unit]
  const voSecs = vo.n * UNITS[vo.unit]
  const defSum = def.reduce((a, b) => a + b, 0)
  const maj = Math.floor(members.length / 2) + 1
  const q = Math.min(Math.max(quorum, maj), Math.max(1, members.length))

  const checks = useMemo(() => {
    if (!loaded) return []
    const e = loaded.escrow
    const target = config.laudoId || (loaded.sample ? SAMPLE.laudo : '')
    const forbidden = new Set([...parties, e.platform, e.admin, target])
    const distinct = new Set(members).size === members.length
    return [
      { ok: !!config.laudoId, text: 'A Laudo contract is configured for this app' },
      { ok: e.resolvers.length === 1 && e.resolvers[0] === target, text: 'Laudo is the escrow’s only dispute resolver' },
      { ok: !loaded.hasTerms, text: 'The escrow has no terms yet' },
      { ok: loaded.balance === 0n, text: loaded.balance === 0n ? 'The escrow is not funded yet' : `The escrow already holds ${amount(loaded.balance)} ${loaded.symbol}; every party must also sign` },
      { ok: !!w.address && w.address === e.admin, text: w.address ? (w.address === e.admin ? 'You are the escrow admin' : 'The connected wallet is not the escrow admin') : 'Connect the escrow admin’s wallet' },
      { ok: members.length >= 1 && members.length <= 9 && distinct && members.every((m) => /^[GC][A-Z2-7]{55}$/.test(m)), text: 'Panel has 1 to 9 different, valid addresses' },
      { ok: members.every((m) => !forbidden.has(m)), text: 'No panel member is a party, the platform, the admin or Laudo' },
      { ok: members.length > 0 && q * 2 > members.length && q <= members.length, text: members.length ? `${q} matching ${q === 1 ? 'vote is' : 'votes are'} a majority of ${members.length}` : 'Add at least one panel member' },
      { ok: evSecs >= MIN && evSecs <= MAX && voSecs >= MIN && voSecs <= MAX, text: 'Each window is between 1 minute and 90 days' },
      { ok: defSum === 100, text: `Default split adds up to 100% (now ${defSum}%)` },
    ]
  }, [loaded, members, q, evSecs, voSecs, defSum, w.address, parties])

  const ready = checks.length > 0 && checks.every((c) => c.ok) && !loaded?.sample

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!loaded || !ready) return
    setBusy(true); setMsg(null)
    try {
      const default_split = new Map<string, number>()
      parties.forEach((p, i) => default_split.set(p, def[i] * 100))
      const tx = await laudo(w.address).register({
        escrow: loaded.escrow.id,
        terms: { panel: members, quorum: q, evidence_secs: BigInt(evSecs), vote_secs: BigInt(voSecs), default_split: sortedByAddress(default_split) },
      })
      const r = tx.result as { isErr?: () => boolean; unwrapErr?: () => unknown }
      if (r?.isErr?.()) throw r.unwrapErr!()
      const sent = await tx.signAndSend()
      setMsg({ ok: true, text: 'Terms set. They can no longer change.', hash: sent.sendTransactionResponse?.hash })
      setLoaded({ ...loaded, hasTerms: true })
    } catch (err) {
      setMsg({ ok: false, text: explain(err) })
    } finally { setBusy(false) }
  }

  return (
    <section className="paper terms-form">
      <h2>Set dispute terms</h2>
      <p>
        Terms decide how a dispute on this escrow is settled. Set them before anyone funds the escrow: funders see them first, and
        they can never change.
      </p>
      <p className="quiet" style={{ fontSize: 'var(--t-sm)' }}>
        When you create the escrow on Trustless Work, list only this address as its dispute resolver:{' '}
        {config.laudoId ? <Address a={config.laudoId} full /> : 'no Laudo contract is configured yet'}.
      </p>

      <form onSubmit={(e) => { e.preventDefault(); load() }} className="field" style={{ display: 'flex', gap: '0.5rem', alignItems: 'end' }}>
        <div style={{ flex: 1 }}>
          <label htmlFor="t-escrow">Escrow address</label>
          <input id="t-escrow" value={id} onChange={(e) => setId(e.target.value)} placeholder="C…" spellCheck={false} />
        </div>
        <button className="btn">Load escrow</button>
      </form>
      {loadErr && <p className="error" role="alert">{loadErr}</p>}

      {loaded && (
        <form onSubmit={submit}>
          <hr className="rule" />
          {loaded.sample && <p className="quiet" style={{ fontSize: 'var(--t-xs)' }}>Sample escrow, not read from the network. You can fill in the form, but not sign it.</p>}
          <p style={{ marginTop: 0 }}>
            <b>{loaded.escrow.title || 'Untitled escrow'}</b>: {amount(loaded.escrow.amount)} {loaded.symbol} for the parties below.
          </p>

          <h2>Panel</h2>
          <p className="quiet" style={{ fontSize: 'var(--t-sm)' }}>People who review the evidence and vote. Choose people both sides can accept.</p>
          {panel.map((p, i) => (
            <div className="field" key={i} style={{ display: 'flex', gap: '0.5rem', alignItems: 'end' }}>
              <div style={{ flex: 1 }}>
                <label htmlFor={`pm-${i}`}>Member {i + 1}</label>
                <input id={`pm-${i}`} value={p} onChange={(e) => setPanel(panel.map((x, j) => (j === i ? e.target.value : x)))} placeholder="G…" spellCheck={false} />
              </div>
              {panel.length > 1 && <button type="button" className="btn" onClick={() => setPanel(panel.filter((_, j) => j !== i))} aria-label={`Remove member ${i + 1}`}>Remove</button>}
            </div>
          ))}
          {panel.length < 9 && <button type="button" className="btn" onClick={() => setPanel([...panel, ''])}>Add a member</button>}

          <div className="grid2" style={{ marginTop: '1.25rem' }}>
            <div className="field">
              <label htmlFor="quorum">Matching votes needed</label>
              <select id="quorum" value={q} onChange={(e) => setQuorum(Number(e.target.value))}>
                {Array.from({ length: Math.max(1, members.length) - maj + 1 }, (_, k) => maj + k).map((n) => (
                  <option key={n} value={n}>{n} of {members.length || 1}</option>
                ))}
              </select>
              <p className="hint">Must be a majority, so two different splits can never both pass.</p>
            </div>
          </div>

          <h2>Windows</h2>
          <div className="grid2">
            <Window label="Evidence window" v={ev} set={setEv} hint="Starts when the case opens." />
            <Window label="Voting window" v={vo} set={setVo} hint="Starts when evidence closes." />
          </div>

          <h2>If the panel stays silent</h2>
          <p className="quiet" style={{ fontSize: 'var(--t-sm)' }}>Paid automatically when voting closes without a quorum. Refunding the client is a common choice.</p>
          {parties.map((p, i) => (
            <div className="slider-row" key={p}>
              <label style={{ margin: 0 }}>
                {loaded.escrow.approvers.includes(p) ? 'Client' : 'Provider'} <Address a={p} />
                <input type="range" min={0} max={100} step={5} value={def[i] ?? 0}
                  onChange={(e) => {
                    const v = Number(e.target.value); const next = [...def]; next[i] = v
                    if (parties.length === 2) next[1 - i] = 100 - v
                    setDef(next)
                  }} />
              </label>
              <span>{def[i] ?? 0}%</span>
            </div>
          ))}

          <h2>Before you sign</h2>
          <ul className="checks">
            {checks.map((c) => <li key={c.text} className={c.ok ? 'pass' : 'fail'}>{c.text}</li>)}
          </ul>
          {loaded.balance !== 0n && (
            <p className="error">This escrow is already funded, so every party must sign the same terms. That needs a multi-signer transaction; use the CLI script for now.</p>
          )}
          <button className="btn seal" disabled={!ready || busy}>{busy ? 'Waiting for your wallet…' : 'Set terms'}</button>
          {msg && (
            <p className={`status ${msg.ok ? 'ok' : 'error'}`} role="status">
              {msg.text}{' '}
              {msg.hash && <a href={`${config.explorer}/tx/${msg.hash}`} target="_blank" rel="noreferrer">View the transaction</a>}{' '}
              {msg.ok && <Link to={`/case/${loaded.escrow.id}`}>Open the case file</Link>}
            </p>
          )}
        </form>
      )}
    </section>
  )
}

function Window({ label, v, set, hint }: { label: string; v: { n: number; unit: Unit }; set: (x: { n: number; unit: Unit }) => void; hint: string }) {
  const id = label.replace(/\s/g, '-').toLowerCase()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <input id={id} type="number" min={1} value={v.n} onChange={(e) => set({ ...v, n: Number(e.target.value) })} style={{ width: '6rem' }} />
        <select value={v.unit} onChange={(e) => set({ ...v, unit: e.target.value as Unit })} aria-label={`${label} unit`}>
          <option value="minutes">minutes</option><option value="hours">hours</option><option value="days">days</option>
        </select>
      </div>
      <p className="hint">{hint}</p>
    </div>
  )
}
