import { useState, type FormEvent } from 'react'
import { useWallet } from '../lib/useWallet'

/** Ways to sign in: a passkey (no wallet needed) or the Varial extension. */
export function SignIn({ compact = false }: { compact?: boolean }) {
  const w = useWallet()
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')

  function create(ev: FormEvent) {
    ev.preventDefault()
    if (name.trim()) void w.createPasskey(name.trim())
  }

  return (
    <div className={compact ? 'signin compact' : 'signin'}>
      {!creating ? (
        <>
          <button className="btn seal" disabled={w.busy} onClick={() => void w.connectPasskey()}>
            {w.busy ? 'Waiting for your passkey…' : 'Sign in with a passkey'}
          </button>
          <p className="hint">
            New here? <button className="linklike" onClick={() => setCreating(true)}>Create a passkey</button>. It uses
            your fingerprint, face or device PIN. No wallet or recovery phrase needed.
          </p>
        </>
      ) : (
        <form onSubmit={create}>
          <label htmlFor="pk-name">Your name, as it appears in your passkey list</label>
          <input id="pk-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ada Obi, arbitrator" autoFocus />
          <button className="btn seal" disabled={w.busy || !name.trim()}>
            {w.busy ? 'Setting up your account…' : 'Create passkey'}
          </button>
          <p className="hint">
            This creates a Stellar smart wallet controlled only by your passkey. Testnet fees are paid for you.{' '}
            <button type="button" className="linklike" onClick={() => setCreating(false)}>Back</button>
          </p>
        </form>
      )}
      <p className="hint or">
        Have a Stellar wallet? <button className="linklike" disabled={w.busy} onClick={() => void w.connect()}>Connect Varial</button>
      </p>
      {w.error && <p className="error" role="alert">{w.error}</p>}
    </div>
  )
}
