import { sortedByAddress } from '../lib/maps'
import { Buffer } from 'buffer'
import { useState, type ChangeEvent } from 'react'
import type { contract } from '@laudo/client'
import { config } from '../config'
import { explain } from '../lib/errors'
import { sha256Hex } from '../lib/format'
import { laudo } from '../lib/stellar'
import { useWallet } from '../lib/useWallet'
import { phaseOf, quorumSplit, type CaseData } from '../lib/case'

type Msg = { ok: boolean; text: string; hash?: string } | null

export function CaseActions({ d, names, onDone }: { d: CaseData; names: Map<string, string>; onDone: () => void }) {
  const w = useWallet()
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<Msg>(null)
  const phase = phaseOf(d)
  const reg = d.registration
  const c = d.case
  const me = w.address
  const isParty = !!reg && reg.parties.includes(me)
  const isPanel = !!reg && reg.terms.panel.includes(me)
  const voted = !!c && c.votes.some((v) => v.member === me)
  const q = reg && c ? quorumSplit(reg, c) : null
  const canSettle = !!c && c.outcome.tag === 'Open' && (phase === 'overdue' || !!q)

  async function run(label: string, build: () => Promise<contract.AssembledTransaction<unknown>>) {
    setBusy(label)
    setMsg(null)
    try {
      const tx = await build()
      const r = tx.result as { isErr?: () => boolean; unwrapErr?: () => unknown } | undefined
      if (r?.isErr?.()) throw r.unwrapErr!()
      const sent = await tx.signAndSend()
      setMsg({ ok: true, text: `${label}: done.`, hash: sent.sendTransactionResponse?.hash })
      onDone()
    } catch (e) {
      setMsg({ ok: false, text: explain(e) })
    } finally {
      setBusy('')
    }
  }

  if (d.sample) {
    return (
      <div className="card">
        <h3>Actions</h3>
        <p>This is sample data, so nothing can be signed here. On a real escrow, parties file evidence, panel members vote, and anyone can settle once the case is ready.</p>
      </div>
    )
  }

  const role = isPanel ? 'a panel member' : isParty ? `a party (${names.get(me) ?? 'party'})` : 'not a party or panel member'

  return (
    <>
      <div className="card">
        <h3>Your role</h3>
        {me ? <p>You are {role} on this case.</p> : (
          <>
            <p>Connect a wallet to act on this case. Anyone can open a ready case or settle it; only parties file evidence and only panel members vote.</p>
            <button className="btn" onClick={w.connect}>Connect wallet</button>
          </>
        )}
      </div>

      {me && phase === 'disputed' && (
        <div className="card">
          <h3>Open the case</h3>
          <p>Starts the evidence window. Anyone can do this.</p>
          <button className="btn seal" disabled={!!busy} onClick={() => run('Case opened', () => laudo(me).open_case({ escrow: d.escrow.id }))}>
            {busy ? 'Waiting for your wallet…' : 'Open the case'}
          </button>
        </div>
      )}

      {me && phase === 'evidence' && isParty && <EvidenceForm busy={busy} onSubmit={(uri, sha) => run('Evidence filed', () => laudo(me).file_evidence({ escrow: d.escrow.id, party: me, uri, sha256: sha }))} />}

      {me && phase === 'voting' && isPanel && !voted && reg && (
        <VoteForm parties={reg.parties} names={names} busy={busy}
          onSubmit={(split, reason) => run('Vote recorded', () => laudo(me).vote({ escrow: d.escrow.id, member: me, split: sortedByAddress(split), reason_uri: reason }))} />
      )}

      {me && canSettle && (
        <div className="card">
          <h3>Settle the case</h3>
          <p>{q ? 'A quorum has voted. Settling pays its split.' : 'Voting closed without a quorum. Settling pays the default split.'} Anyone can do this; nobody's key decides the payout.</p>
          <button className="btn seal" disabled={!!busy} onClick={() => run('Case settled', () => laudo(me).execute({ escrow: d.escrow.id }))}>
            {busy ? 'Waiting for your wallet…' : 'Settle the case'}
          </button>
        </div>
      )}

      {msg && (
        <p className={`status${msg.ok ? ' ok' : ' error'}`} role="status" style={{ color: msg.ok ? '#bfe3cb' : '#f2b8bf' }}>
          {msg.text}{' '}
          {msg.hash && <a href={`${config.explorer}/tx/${msg.hash}`} target="_blank" rel="noreferrer">View the transaction</a>}
        </p>
      )}
    </>
  )
}

function EvidenceForm({ busy, onSubmit }: { busy: string; onSubmit: (uri: string, sha: Buffer) => void }) {
  const [uri, setUri] = useState('')
  const [hex, setHex] = useState('')
  const [name, setName] = useState('')

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (!f) return
    setName(f.name)
    setHex(await sha256Hex(await f.arrayBuffer()))
  }

  return (
    <div className="card">
      <h3>File evidence</h3>
      <p>Upload the file wherever you keep it (IPFS, a drive link), then give its address here. Laudo records the link and the file's fingerprint, so nobody can swap it later.</p>
      <div className="field">
        <label htmlFor="ev-uri">Where the file lives</label>
        <input id="ev-uri" value={uri} onChange={(e) => setUri(e.target.value)} placeholder="ipfs://… or https://…" />
      </div>
      <div className="field">
        <label htmlFor="ev-file">The same file, to fingerprint</label>
        <input id="ev-file" type="file" onChange={pick} />
        <p className="hint">{hex ? `${name}: SHA-256 ${hex.slice(0, 16)}…` : 'The file stays on your device; only its SHA-256 is sent.'}</p>
      </div>
      <button className="btn seal" disabled={!!busy || !uri || !hex} onClick={() => onSubmit(uri, Buffer.from(hex, 'hex'))}>
        {busy ? 'Waiting for your wallet…' : 'File evidence'}
      </button>
    </div>
  )
}

function VoteForm({ parties, names, busy, onSubmit }: {
  parties: string[]; names: Map<string, string>; busy: string
  onSubmit: (split: Map<string, number>, reason: string) => void
}) {
  const [pcts, setPcts] = useState<number[]>(() => parties.map((_, i) => (i === 0 ? 100 : 0)))
  const [reason, setReason] = useState('')
  const sum = pcts.reduce((a, b) => a + b, 0)

  const set = (i: number, v: number) => {
    const next = [...pcts]
    next[i] = Math.max(0, Math.min(100, Math.round(v)))
    if (parties.length === 2) next[1 - i] = 100 - next[i]
    setPcts(next)
  }

  function submit() {
    const m = new Map<string, number>()
    parties.forEach((p, i) => { if (pcts[i] > 0) m.set(p, pcts[i] * 100) })
    onSubmit(m, reason)
  }

  return (
    <div className="card">
      <h3>Vote on the split</h3>
      <p>Your vote counts toward the quorum only if it matches other members' votes exactly.</p>
      {parties.map((p, i) => (
        <div className="slider-row" key={p}>
          <label style={{ margin: 0 }}>
            {names.get(p) ?? 'Party'}
            <input type="range" min={0} max={100} step={5} value={pcts[i]} onChange={(e) => set(i, Number(e.target.value))} aria-label={`Share for ${names.get(p) ?? 'party'}`} />
          </label>
          <span>{pcts[i]}%</span>
        </div>
      ))}
      {sum !== 100 && <p className="error">Shares add up to {sum}%. They must add up to 100%.</p>}
      <div className="field" style={{ marginTop: '0.75rem' }}>
        <label htmlFor="reason">Link to your reasons (optional)</label>
        <input id="reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="ipfs://… or https://…" />
      </div>
      <button className="btn seal" disabled={!!busy || sum !== 100} onClick={submit}>{busy ? 'Waiting for your wallet…' : 'Cast vote'}</button>
    </div>
  )
}
