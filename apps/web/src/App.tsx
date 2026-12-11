import { HashRouter, Route, Routes } from 'react-router-dom'
import { Shell } from './components/Shell'
import { WalletButton } from './components/WalletButton'
import { WalletProvider } from './lib/useWallet'
import { Home } from './pages/Home'
import { CasePage } from './pages/Case'
import { TermsPage } from './pages/Terms'
import { LabPage } from './pages/Lab'

export function App() {
  return (
    <WalletProvider>
    <HashRouter>
      <Shell right={<WalletButton />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/case/:escrow" element={<CasePage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/lab" element={<LabPage />} />
        </Routes>
      </Shell>
    </HashRouter>
    </WalletProvider>
  )
}
