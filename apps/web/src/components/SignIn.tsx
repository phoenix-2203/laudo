import { useState, type FormEvent } from 'react'
import { useT } from '../lib/i18n'
import { useWallet } from '../lib/useWallet'

const ERRORS: Record<string, { en: string; es: string }> = {
  PASSKEY_CLOSED: { en: 'The passkey prompt was closed. Try again when you’re ready.', es: 'Se cerró la ventana de la passkey. Vuelve a intentarlo cuando quieras.' },
  VARIAL_MISSING: { en: 'Varial isn’t installed in this browser. Install it from varial.app, or use a passkey.', es: 'Varial no está instalado en este navegador. Instálalo desde varial.app, o usa una passkey.' },
}

/** Every way to sign in: passkey, Varial, or a throwaway testnet key. */
export function SignIn() {
  const w = useWallet()
  const { t, lang } = useT()
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')

  const create = (ev: FormEvent) => {
    ev.preventDefault()
    if (name.trim()) void w.createPasskey(name.trim())
  }
  const err = w.error && (ERRORS[w.error]?.[lang] ?? w.error)

  return (
    <div className="stack" style={{ ['--gap' as string]: '10px' }}>
      {!creating ? (
        <div className="choice">
          <button disabled={w.busy} onClick={() => void w.connectPasskey()}>
            <strong>{t('try.passkey')}</strong>
            <span>{lang === 'es' ? 'Huella, rostro o PIN del dispositivo.' : 'Fingerprint, face or device PIN.'}</span>
          </button>
          <button disabled={w.busy} onClick={() => setCreating(true)}>
            <strong>{t('try.passkeyNew')}</strong>
            <span>{lang === 'es' ? 'Sin extensión ni frase de recuperación. Las comisiones de testnet corren por nuestra cuenta.' : 'No extension, no recovery phrase. We pay the testnet fees.'}</span>
          </button>
          <button disabled={w.busy} onClick={() => void w.connect()}>
            <strong>{t('try.varial')}</strong>
            <span>{lang === 'es' ? 'Tu billetera de Stellar, en testnet.' : 'Your Stellar wallet, on testnet.'}</span>
          </button>
          <button disabled={w.busy} onClick={() => void w.useDemoKey()}>
            <strong>{t('try.quick')}</strong>
            <span>{t('try.quickNote')}</span>
          </button>
        </div>
      ) : (
        <form className="stack" style={{ ['--gap' as string]: '10px' }} onSubmit={create}>
          <label>
            {lang === 'es' ? 'Tu nombre, como aparecerá en tu lista de passkeys' : 'Your name, as it will appear in your passkey list'}
            <input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </label>
          <div className="row">
            <button className="btn" disabled={w.busy || !name.trim()}>
              {w.busy ? <span className="spin" /> : null} {lang === 'es' ? 'Crear passkey' : 'Create passkey'}
            </button>
            <button type="button" className="btn ghost" onClick={() => setCreating(false)}>{lang === 'es' ? 'Volver' : 'Back'}</button>
          </div>
        </form>
      )}
      {w.busy && !creating && <p className="muted small"><span className="spin" /> {t('common.loading')}</p>}
      {err && <p className="error small" role="alert">{err}</p>}
    </div>
  )
}
