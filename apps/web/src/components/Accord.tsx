import { amount, pct } from '../lib/format'

/**
 * The split bar. Lavender from the left is the client's share,
 * sage from the right the freelancer's. `providerBps` is 0 to 10000.
 */
export function Accord({
  providerBps, small, client, provider, clientLabel, providerLabel, symbol = '',
}: {
  providerBps: number
  small?: boolean
  client?: bigint
  provider?: bigint
  clientLabel?: string
  providerLabel?: string
  symbol?: string
}) {
  const p = Math.max(0, Math.min(10_000, providerBps))
  return (
    <div>
      <div
        className={`accord${small ? ' small' : ''}`}
        style={{ ['--split' as string]: `${p / 100}%` }}
        role="img"
        aria-label={`${pct(10_000 - p)} to the client, ${pct(p)} to the freelancer`}
      >
        <span className="c" />
        <span className="p" />
        <span className="seam" />
      </div>
      {!small && (
        <div className="accord-legend">
          <div className="c">
            <div className="who">{clientLabel ?? 'Client'}</div>
            <div className="amt">{client != null ? `${amount(client)} ${symbol}` : pct(10_000 - p)}</div>
          </div>
          <div className="p">
            <div className="who">{providerLabel ?? 'Freelancer'}</div>
            <div className="amt">{provider != null ? `${amount(provider)} ${symbol}` : pct(p)}</div>
          </div>
        </div>
      )}
    </div>
  )
}
