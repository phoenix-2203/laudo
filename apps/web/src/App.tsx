import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import { Shell } from './components/Shell'
import { WalletButton } from './components/WalletButton'
import { I18nProvider } from './lib/i18n'
import { WalletProvider } from './lib/useWallet'
import { AwardPage } from './pages/Award'
import { BuildersPage } from './pages/Builders'
import { HistoryPage } from './pages/History'
import { CasePage, CheckPage } from './pages/Case'
import { Home } from './pages/Home'
import { ProofPage } from './pages/Proof'
import { TryPage } from './pages/Try'

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

export function App() {
  return (
    <I18nProvider>
      <WalletProvider>
        <HashRouter>
          <ScrollTop />
          <Shell right={<WalletButton />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/try" element={<TryPage />} />
              <Route path="/check" element={<CheckPage />} />
              <Route path="/case/:net/:escrow" element={<CasePage />} />
              <Route path="/case/:net/:escrow/:milestone" element={<CasePage />} />
              <Route path="/award/:net/:escrow" element={<AwardPage />} />
              <Route path="/award/:net/:escrow/:milestone" element={<AwardPage />} />
              <Route path="/proof" element={<ProofPage />} />
              <Route path="/builders" element={<BuildersPage />} />
              <Route path="/history" element={<HistoryPage />} />
              <Route path="/case/:escrow" element={<LegacyCase />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Shell>
        </HashRouter>
      </WalletProvider>
    </I18nProvider>
  )
}

function LegacyCase() {
  const id = useLocation().pathname.split('/').pop()
  return <Navigate to={`/case/testnet/${id}`} replace />
}
