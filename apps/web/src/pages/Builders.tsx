import { useState } from 'react'
import { config, NETS } from '../config'
import { Address } from '../components/Address'
import { useT } from '../lib/i18n'

export function BuildersPage() {
  const { t, lang } = useT()
  const es = lang === 'es'
  const [panel, setPanel] = useState(3)
  const [quorum, setQuorum] = useState(2)
  const [evDays, setEvDays] = useState(3)
  const [voteDays, setVoteDays] = useState(7)
  const [def, setDef] = useState(50)
  const [copied, setCopied] = useState('')

  const step1 = `// 1. Create the escrow with Laudo as its only dispute resolver.
//    Everything else in your Trustless Work flow stays the same.
const LAUDO = '${config.laudoId}' // testnet

roles: {
  approver: client,
  serviceProvider: freelancer,
  platformAddress: platform,
  releaseSigner: client,
  disputeResolver: LAUDO,   // <- the only change
  receiver: freelancer,
}`

  const panelList = Array.from({ length: panel }, (_, i) => `    'G…PANEL${i + 1}',`).join('\n')
  const step2 = `// 2. Register the dispute terms. The escrow's admin and every party sign,
//    so nobody has a panel imposed on them. Terms can't change afterwards.
import { Client } from '@laudo/client'

const laudo = new Client({ contractId: LAUDO, rpcUrl, networkPassphrase, publicKey: admin })
const tx = await laudo.register({
  escrow: escrowId,
  terms: {
    kind: { tag: 'SingleMain', values: undefined }, // or SingleDevelop, MultiMain, MultiDevelop
    panel: [
${panelList}
    ],
    quorum: ${quorum},
    evidence_secs: ${evDays * 86400}n,  // ${evDays} days to file evidence
    vote_secs: ${voteDays * 86400}n,     // then ${voteDays} days to vote
    // If nobody acts: ${def}% to the freelancer, ${100 - def}% to the client.
    default_split: new Map([[client, ${(100 - def) * 100}], [freelancer, ${def * 100}]]), // sort keys by address
  },
})
await tx.signAuthEntries(/* client, freelancer */)
await tx.signAndSend()`

  const step3 = `// 3. When someone disputes on Trustless Work, anyone opens the case.
await (await laudo.open_case({ escrow: escrowId, milestone: 0 })).signAndSend()
// From here: sealed offers, evidence, panel votes, and execute(), which anyone can call.`

  const copy = (k: string, s: string) => { void navigator.clipboard?.writeText(s); setCopied(k); setTimeout(() => setCopied(''), 1500) }

  return (
    <div className="wrap" style={{ padding: '56px 24px 80px' }}>
      <h1>{t('builders.h1')}</h1>
      <p className="lede" style={{ margin: '16px 0 12px' }}>{t('builders.lede')}</p>
      <p className="small muted">Laudo, testnet: <Address a={NETS.testnet.laudoId} full /></p>

      <div className="try-grid" style={{ gridTemplateColumns: '300px 1fr', marginTop: 40 }}>
        <aside className="panel flat stack" style={{ ['--gap' as string]: '16px' }}>
          <h3>{es ? 'Tus términos' : 'Your terms'}</h3>
          <label>{es ? 'Miembros del panel' : 'Panel members'}: {panel}
            <input type="range" min={1} max={9} value={panel} onChange={(e) => { const n = Number(e.target.value); setPanel(n); setQuorum(Math.floor(n / 2) + 1) }} />
          </label>
          <label>{es ? 'Quórum' : 'Quorum'}: {quorum}
            <input type="range" min={Math.floor(panel / 2) + 1} max={panel} value={quorum} onChange={(e) => setQuorum(Number(e.target.value))} />
          </label>
          <label>{es ? 'Días para pruebas' : 'Days for evidence'}: {evDays}
            <input type="range" min={1} max={30} value={evDays} onChange={(e) => setEvDays(Number(e.target.value))} />
          </label>
          <label>{es ? 'Días para votar' : 'Days to vote'}: {voteDays}
            <input type="range" min={1} max={30} value={voteDays} onChange={(e) => setVoteDays(Number(e.target.value))} />
          </label>
          <label>{es ? 'Si nadie actúa, al freelancer' : 'If nobody acts, to the freelancer'}: {def}%
            <input type="range" min={0} max={100} step={5} value={def} onChange={(e) => setDef(Number(e.target.value))} />
          </label>
        </aside>
        <div className="stack" style={{ ['--gap' as string]: '20px' }}>
          <Code s={step1} copied={copied === '1'} onCopy={() => copy('1', step1)} es={es} />
          <Code s={step2} copied={copied === '2'} onCopy={() => copy('2', step2)} es={es} />
          <Code s={step3} copied={copied === '3'} onCopy={() => copy('3', step3)} es={es} />
          <p className="note small">
            {es
              ? 'Laudo funciona con las cuatro versiones de escrow v2 de Trustless Work: single-release y multi-release, de mainnet y develop.'
              : 'Laudo works with all four Trustless Work v2 escrow builds: single- and multi-release, mainnet and develop.'}
          </p>
        </div>
      </div>
    </div>
  )
}

function Code({ s, copied, onCopy, es }: { s: string; copied: boolean; onCopy: () => void; es: boolean }) {
  return (
    <div style={{ position: 'relative' }}>
      <pre className="code"><code>{s}</code></pre>
      <button className="btn quiet small" style={{ position: 'absolute', top: 10, right: 10 }} onClick={onCopy}>{copied ? (es ? 'Copiado' : 'Copied') : (es ? 'Copiar' : 'Copy')}</button>
    </div>
  )
}
