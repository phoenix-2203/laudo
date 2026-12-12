import { useEffect, useRef, useState } from 'react'
import { short } from '../lib/format'
import { useWallet } from '../lib/useWallet'
import { SignIn } from './SignIn'

export function WalletButton() {
  const w = useWallet()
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
    const how = w.kind === 'passkey' ? 'Passkey wallet' : 'Varial'
    return (
      <button className="btn on-baize" onClick={w.disconnect} title={`${how}: ${w.address}. Click to sign out.`}>
        {w.kind === 'passkey' && <span className="pk-dot" aria-hidden="true" />}{short(w.address, 4)}
      </button>
    )
  }
  return (
    <div className="signin-menu" ref={box}>
      <button className="btn on-baize" aria-expanded={open} onClick={() => setOpen(!open)}>Sign in</button>
      {open && <div className="signin-pop" role="dialog" aria-label="Sign in"><SignIn compact /></div>}
    </div>
  )
}
