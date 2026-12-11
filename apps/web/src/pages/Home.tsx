import { useState, type FormEvent, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { Registration } from '@laudo/client'
import { Address } from '../components/Address'
import { config } from '../config'
import { amount } from '../lib/format'
import { assess, type Risk } from '../lib/risk'
import { getEscrow, getLaudoState, isValidContractId, tokenSymbol, type EscrowView } from '../lib/stellar'
import { SAMPLE, sampleCase, sampleRiskyEscrow } from '../lib/sample'

interface Checked { escrow: EscrowView; risk: Risk; reg: Registration | null; sample: boolean; symbol: string }

const count = (n: number) => ['No', 'One', 'Two', 'Three', 'Four', 'Five'][n] ?? String(n)

function Verdict({ c }: { c: Checked }) {
  const { escrow: e, risk, reg } = c
  const money = `${amount(e.amount)} ${c.symbol || 'tokens'}`
  switch (risk.level) {
    case 'single-key':
      if (e.resolved) return (
        <>
          <p className="verdict bad">
            {risk.keysThatActAlone === 1
              ? `One key settled this escrow's ${money} on its own.`
              : `This escrow's ${money} were settled by one of ${count(risk.keysThatActAlone).toLowerCase()} keys, alone.`}
          </p>
          <p className="quiet">
            Any one listed dispute resolver could settle the dispute by itself, and one did. No vote, no deadline and
            no terms agreed before funding.
          </p>
        </>
      )
      return (
        <>
          <p className="verdict bad">
            {risk.keysThatActAlone === 1
              ? `One key decides where all ${money} go in a dispute.`
              : `${count(risk.keysThatActAlone)} keys can each send all ${money} anywhere, alone.`}
          </p>
          <p className="quiet">
            Any one listed dispute resolver can settle the dispute by itself. There is no deadline, so if none of them acts,
            the money stays locked.
          </p>
        </>
      )
    case 'laudo-bypassable':
      return (
        <>
          <p className="verdict bad">Laudo is listed, but {count(risk.keysThatActAlone).toLowerCase()} other {risk.keysThatActAlone === 1 ? 'key' : 'keys'} can still act alone.</p>
          <p className="quiet">Laudo only protects an escrow when it is the only dispute resolver.</p>
        </>
      )
    case 'laudo-no-terms':
      return (
        <>
          <p className="verdict bad">Laudo is the resolver, but no terms are set yet.</p>
          <p className="quiet">The escrow admin should set terms before anyone funds it. Once money is in, terms need every party's signature.</p>
        </>
      )
    case 'laudo':
      return (
        <>
          <p className="verdict good">No single key can move this money.</p>
          <p className="quiet">
            A panel of {reg!.terms.panel.length} decides with {reg!.terms.quorum} matching votes. If the panel stays silent past its
            deadline, the default split agreed before funding is paid.
          </p>
        </>
      )
    default:
      return <p className="verdict bad">This escrow lists no dispute resolver.</p>
  }
}

export function Home() {
  const [params] = useSearchParams()
  const [id, setId] = useState(params.get('escrow') ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [checked, setChecked] = useState<Checked | null>(() => {
    const e = sampleRiskyEscrow()
    return { escrow: e, risk: assess(e, SAMPLE.laudo, null), reg: null, sample: true, symbol: 'USDC' }
  })

  function showSample(which: 'risky' | 'laudo') {
    setErr('')
    if (which === 'risky') {
      const e = sampleRiskyEscrow()
      setChecked({ escrow: e, risk: assess(e, SAMPLE.laudo, null), reg: null, sample: true, symbol: 'USDC' })
    } else {
      const s = sampleCase('awarded')
      setChecked({ escrow: s.escrow, risk: assess(s.escrow, SAMPLE.laudo, s.registration), reg: s.registration, sample: true, symbol: 'USDC' })
    }
  }

  useEffect(() => {
    const v = params.get('escrow')
    if (v) void runCheck(v.trim())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function check(ev: FormEvent) {
    ev.preventDefault()
    void runCheck(id.trim())
  }

  async function runCheck(v: string) {
    setErr('')
    if (!isValidContractId(v)) { setErr('That is not a contract address. Trustless Work escrows start with C and are 56 characters long.'); return }
    setBusy(true)
    try {
      const escrow = await getEscrow(v)
      const [reg, symbol] = await Promise.all([
        escrow.resolvers.includes(config.laudoId) ? getLaudoState(v).then((s) => s.registration) : null,
        tokenSymbol(escrow.token),
      ])
      setChecked({ escrow, risk: assess(escrow, config.laudoId, reg), reg, sample: false, symbol })
    } catch (e) {
      setErr(`Couldn't read an escrow at that address on ${config.network}. Check the network and the address. (${(e as Error).message.slice(0, 140)})`)
    } finally {
      setBusy(false)
    }
  }

  const c = checked
  return (
    <>
      <section className="hero">
        <div>
          <h1>Who can move the money in your escrow?</h1>
          <p className="lede">
            In a Trustless Work escrow, any one dispute resolver can settle a dispute alone. Laudo replaces that key with a panel,
            deadlines and a default outcome.
          </p>
          <form className="check" onSubmit={check}>
            <label htmlFor="escrow">Trustless Work escrow address</label>
            <div className="row">
              <input id="escrow" value={id} onChange={(e) => setId(e.target.value)} placeholder="C…" spellCheck={false} autoComplete="off" />
              <button className="btn seal" disabled={busy}>{busy ? 'Checking…' : 'Check escrow'}</button>
            </div>
            {err && <p className="error" role="alert" style={{ color: '#f2b8bf' }}>{err}</p>}
            <p className="examples">
              Or view a sample: <button type="button" onClick={() => showSample('risky')}>escrow with three resolvers</button>,{' '}
              <button type="button" onClick={() => showSample('laudo')}>escrow protected by Laudo</button>
            </p>
          </form>
        </div>

        {c && (
          <article className="paper slip" aria-live="polite">
            {c.sample && <p className="quiet" style={{ fontSize: 'var(--t-xs)', marginTop: 0 }}>Sample data, not read from the network.</p>}
            <p className="quiet" style={{ margin: 0 }}>{c.escrow.title || 'Untitled escrow'}, a Trustless Work {c.escrow.version} escrow</p>
            <Verdict c={c} />
            <ul className="keys">
              {c.risk.resolvers.map((r) => (
                <li key={r.address}>
                  <Address a={r.address} />
                  <span className="what">{r.kind === 'laudo' ? 'Laudo: a panel decides' : 'Can settle alone'}</span>
                </li>
              ))}
            </ul>
            {(c.risk.level === 'laudo' || c.risk.level === 'laudo-no-terms') && (
              <Link className="btn" to={c.sample ? '/case/sample' : `/case/${c.escrow.id}`}>Open the case file</Link>
            )}
            {c.risk.level === 'single-key' && (
              <p className="quiet" style={{ fontSize: 'var(--t-sm)', marginBottom: 0 }}>
                New escrow? Name Laudo as its only dispute resolver, then <Link to="/terms">set its terms</Link> before funding.
              </p>
            )}
          </article>
        )}
      </section>

      <section className="how" aria-label="How Laudo works">
        <div>
          <h3>Terms before money</h3>
          <p>The escrow admin sets a panel, a quorum, evidence and voting windows, and a default split. Funders see them first, and they never change.</p>
        </div>
        <div>
          <h3>Evidence, then votes</h3>
          <p>Each side files evidence in its window. Panel members vote on a split; matching votes from a majority decide it.</p>
        </div>
        <div>
          <h3>Paid by the contract</h3>
          <p>Laudo calls the escrow itself. No one signs the payout, and if the panel is silent, the default is paid on time.</p>
        </div>
      </section>
    </>
  )
}
