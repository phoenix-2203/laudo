import { HashRouter, Route, Routes } from 'react-router-dom'
import { Shell } from './components/Shell'

function Placeholder({ title }: { title: string }) {
  return <section className="paper"><h2>{title}</h2><p className="quiet">Coming next.</p></section>
}

export function App() {
  return (
    <HashRouter>
      <Shell>
        <Routes>
          <Route path="/" element={<Placeholder title="Check an escrow" />} />
          <Route path="/terms" element={<Placeholder title="Set terms" />} />
          <Route path="/lab" element={<Placeholder title="Attack lab" />} />
        </Routes>
      </Shell>
    </HashRouter>
  )
}
