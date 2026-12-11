import type { ReactNode } from 'react'
import { NavLink, Link } from 'react-router-dom'
import { config } from '../config'

export function Shell({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <>
      <header className="bar">
        <Link to="/" className="wordmark">
          <img src={`${import.meta.env.BASE_URL}seal.svg`} alt="" />
          Laudo
        </Link>
        <nav aria-label="Main">
          <NavLink to="/" end>Check an escrow</NavLink>
          <NavLink to="/terms">Set terms</NavLink>
          <NavLink to="/lab">Attack lab</NavLink>
        </nav>
        <span className="spacer" />
        <span className="net">Stellar <b>{config.network}</b></span>
        {right}
      </header>
      {!config.laudoId && (
        <p className="notice">
          No Laudo contract is configured yet. Set <code>VITE_LAUDO_ID</code> to the contract printed by{' '}
          <code>scripts/testnet-e2e.sh</code>. Checking escrows still works.
        </p>
      )}
      <main>{children}</main>
      <footer className="foot">
        Laudo is open source (MIT). It works with Trustless Work v2 single-release escrows on Stellar.
      </footer>
    </>
  )
}
