import { Address, Tx } from '../components/Address'
import { useT } from '../lib/i18n'
import { RUN, SCAN } from '../lib/proof'

const KIND: Record<string, string> = {
  SingleMain: 'Single-release v2 (mainnet build)',
  SingleDevelop: 'Single-release v2 (Trustless Work API, testnet)',
  MultiMain: 'Multi-release v2 (mainnet build)',
  MultiDevelop: 'Multi-release v2 (develop build)',
}
const OUT: Record<string, [string, string]> = {
  Settled: ['Settled by sealed offers', 'Acuerdo por ofertas selladas'],
  PanelDecision: ['Panel decided', 'Decidió el panel'],
  DefaultApplied: ['Default split paid', 'Reparto por defecto'],
}

export function ProofPage() {
  const { t, lang } = useT()
  const es = lang === 'es'
  const runs = Object.values(RUN.runs)
  const attacks = runs.flatMap((r) => Object.entries(r.attacks ?? {}).map(([k, v]) => ({ kind: r.kind, k, v })))
  return (
    <div className="wrap" style={{ padding: '56px 24px 80px' }}>
      <h1>{t('proof.h1')}</h1>
      <p className="lede" style={{ margin: '16px 0 12px' }}>{t('proof.lede')}</p>
      <p className="small muted">Laudo <Address a={RUN.laudo} full /> · {new Date(RUN.startedAt).toUTCString()}</p>

      <section className="section" style={{ borderTop: 0, paddingTop: 40 }}>
        <h2 style={{ marginBottom: 20 }}>{t('proof.runs')}</h2>
        <div className="scroll-x">
          <table>
            <thead><tr><th>{es ? 'Versión' : 'Build'}</th><th>Escrow</th><th>{es ? 'Resultado' : 'Outcome'}</th><th>{es ? 'Pagos' : 'Paid'}</th><th>{es ? 'Transacciones' : 'Transactions'}</th></tr></thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.kind}>
                  <td>{KIND[r.kind] ?? r.kind}</td>
                  <td><Address a={r.escrow} /></td>
                  <td>{OUT[r.outcome]?.[es ? 1 : 0] ?? r.outcome}</td>
                  <td className="small">
                    {r.freelancerGot && <div>{es ? 'Freelancer' : 'Freelancer'} {r.freelancerGot} XLM</div>}
                    {r.clientGot && <div>{es ? 'Cliente' : 'Client'} {r.clientGot} XLM</div>}
                    {r.leftInEscrow && <div className="muted">{es ? 'Otros hitos siguen en el escrow' : 'Other milestones stay in escrow'}: {r.leftInEscrow}</div>}
                    {r.held && <div className="muted">{es ? 'Retenido por Laudo (la cuenta del receptor fue eliminada), luego reclamado' : 'Held by Laudo (receiver’s account was deleted), then claimed'}: {r.claimed}</div>}
                  </td>
                  <td className="small">{Object.entries(r.txs).map(([k, h]) => <span key={k} style={{ marginRight: 10, whiteSpace: 'nowrap' }}><Tx hash={h} label={k} /></span>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section">
        <h2 style={{ marginBottom: 20 }}>{t('proof.refusals')}</h2>
        <div className="scroll-x">
          <table>
            <thead><tr><th>{es ? 'Intento' : 'Attempt'}</th><th>{es ? 'Respuesta del contrato' : 'Contract’s answer'}</th></tr></thead>
            <tbody>{attacks.map((a) => <tr key={a.kind + a.k}><td>{a.k.replace(/([A-Z])/g, ' $1').toLowerCase()}</td><td className="mono small">{a.v}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="note" style={{ marginTop: 24 }}>
          {t('proof.tests')}{' '}
          <a href="https://github.com/phoenix-2203/laudo/blob/main/contracts/laudo/src/test.rs">contracts/laudo/src/test.rs</a>
        </p>
      </section>

      <section className="section">
        <h2 style={{ marginBottom: 12 }}>{t('scan.h2')}</h2>
        <p className="lede" style={{ marginBottom: 24 }}>{t('scan.lede')}</p>
        <dl className="facts">
          <dt>{es ? 'Pagos de comisión leídos' : 'Fee payouts read'}</dt><dd>{SCAN.feePayouts.toLocaleString()}</dd>
          <dt>{es ? 'Escrows que pagaron comisión' : 'Escrows that paid a fee'}</dt><dd>{SCAN.escrowsWithFees}</dd>
          <dt>{es ? 'Entre dos partes distintas' : 'Between two different parties'}</dt><dd>{SCAN.twoPartyEscrows}</dd>
          <dt>{es ? 'Con un solo resolvedor' : 'With a single resolver'}</dt><dd>{SCAN.singleResolver}</dd>
          <dt>{es ? 'Disputas en mainnet' : 'Mainnet disputes'}</dt><dd>{SCAN.disputes}</dd>
        </dl>
        <p className="note" style={{ marginTop: 24 }}>{t('scan.credit')}</p>
      </section>
    </div>
  )
}
