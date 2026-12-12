import { useEffect, useRef, useState } from 'react'
import { short } from '../lib/format'
import { useT } from '../lib/i18n'
import { useWallet } from '../lib/useWallet'
import { SignIn } from './SignIn'

export function WalletButton() {
  const w = useWallet()
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => { if (w.address) setOpen(false) }, [w.address])
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])

  if (w.address) {
    return (
      <button className="btn ghost small" onClick={w.disconnect} title={`${w.address}. ${t('wallet.signOut')}`}>
        <span className="mono">{short(w.address, 4)}</span>
      </button>
    )
  }
  return (
    <div ref={box} style={{ position: 'relative' }}>
      <button className="btn small" aria-expanded={open} onClick={() => setOpen(!open)}>{t('wallet.signIn')}</button>
      {open && (
        <div role="dialog" aria-label={t('wallet.signIn')} className="panel" style={{ position: 'absolute', right: 0, top: 44, width: 340, padding: 16, boxShadow: '0 20px 60px #0008', zIndex: 20 }}>
          <SignIn />
        </div>
      )}
    </div>
  )
}
