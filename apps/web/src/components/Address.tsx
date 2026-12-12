import { NETS, type Net } from '../config'
import { short } from '../lib/format'

export function Address({ a, net = 'testnet', label, full }: { a: string; net?: Net; label?: string; full?: boolean }) {
  const kind = a.startsWith('C') ? 'contract' : 'account'
  return (
    <a className={label ? undefined : 'mono'} href={`${NETS[net].explorer}/${kind}/${a}`} target="_blank" rel="noreferrer" title={a}>
      {label ?? (full ? a : short(a, 5))}
    </a>
  )
}

export function Tx({ hash, net = 'testnet', label }: { hash: string; net?: Net; label?: string }) {
  return (
    <a className={label ? undefined : 'mono'} href={`${NETS[net].explorer}/tx/${hash}`} target="_blank" rel="noreferrer" title={hash}>
      {label ?? short(hash, 6)}
    </a>
  )
}
