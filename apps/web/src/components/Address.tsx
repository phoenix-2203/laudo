import { config } from '../config'
import { short } from '../lib/format'

export function Address({ a, label, full }: { a: string; label?: string; full?: boolean }) {
  const kind = a.startsWith('C') ? 'contract' : 'account'
  return (
    <span className="addr" title={a}>
      <a href={`${config.explorer}/${kind}/${a}`} target="_blank" rel="noreferrer">
        {label ?? (full ? a : short(a, 5))}
      </a>
    </span>
  )
}
