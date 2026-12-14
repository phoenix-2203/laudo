import { useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useT } from '../lib/i18n'
import { Mark } from './Mark'

export function Shell({ children, right }: { children: ReactNode; right?: ReactNode }) {
  const { t, lang, setLang } = useT()
  const [open, setOpen] = useState(false)
  return (
    <>
      <a href="#main" className="sr">Skip to content</a>
      <header className="top">
        <div className="wrap">
          <Link to="/" className="brand" aria-label="Laudo, home">
            <Mark />
            Laudo
          </Link>
          <nav className={`nav${open ? ' open' : ''}`} aria-label="Main" onClick={() => setOpen(false)}>
            <NavLink to="/try">{t('nav.try')}</NavLink>
            <NavLink to="/check">{t('nav.check')}</NavLink>
            <NavLink to="/history">{t('nav.history')}</NavLink>
            <NavLink to="/proof">{t('nav.proof')}</NavLink>
            <NavLink to="/builders">{t('nav.builders')}</NavLink>
          </nav>
          <div className="tools">
            <span className="net">{t('net.testnet')}</span>
            <button className="lang" onClick={() => setLang(lang === 'en' ? 'es' : 'en')} aria-label={lang === 'en' ? 'Ver en español' : 'View in English'}>
              {lang === 'en' ? 'ES' : 'EN'}
            </button>
            {right}
            <button className="btn ghost small menu" aria-expanded={open} aria-label="Menu" onClick={() => setOpen(!open)}>☰</button>
          </div>
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="site-foot">
        <div className="wrap">
          <span>{t('foot.built')} MIT.</span>
          <span className="row">
            <a href="https://github.com/phoenix-2203/laudo">GitHub</a>
            <Link to="/proof">{t('nav.proof')}</Link>
            <Link to="/builders">{t('nav.builders')}</Link>
          </span>
        </div>
      </footer>
    </>
  )
}
