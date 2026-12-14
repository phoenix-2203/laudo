import { useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useT } from '../lib/i18n'
import { applyTheme, savedTheme } from '../lib/theme'
import { Mark } from './Mark'

export function Shell({ children, right }: { children: ReactNode; right?: ReactNode }) {
  const { t, lang, setLang } = useT()
  const [open, setOpen] = useState(false)
  const [theme, setTheme] = useState(savedTheme)
  const flip = () => { const t = theme === 'dark' ? 'light' : 'dark'; setTheme(t); applyTheme(t) }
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
            <button className="lang theme" onClick={flip} aria-pressed={theme === 'light'}
              aria-label={theme === 'dark' ? (lang === 'es' ? 'Modo claro' : 'Light mode') : (lang === 'es' ? 'Modo oscuro' : 'Dark mode')}
              title={theme === 'dark' ? (lang === 'es' ? 'Modo claro' : 'Light mode') : (lang === 'es' ? 'Modo oscuro' : 'Dark mode')}>
              {theme === 'dark'
                ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" /></svg>
                : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" /></svg>}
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
