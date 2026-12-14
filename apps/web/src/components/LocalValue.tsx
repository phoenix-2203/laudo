import { useEffect, useState } from 'react'
import type { Net } from '../config'
import { currencies, priceIn } from '../lib/reflector'

/** "≈ 1,234.56 BRL" for an amount of a token, priced by Reflector, with a currency picker. */
export function LocalValue({ net, symbol, units, lang }: { net: Net; symbol: string; units: bigint; lang: string }) {
  const [list, setList] = useState<string[]>([])
  const [fiat, setFiat] = useState(() => {
    try { return localStorage.getItem('laudo.fiat') || 'USD' } catch { return 'USD' }
  })
  const [p, setP] = useState<{ price: number; at: number } | null | undefined>(undefined)

  useEffect(() => { currencies(net).then(setList).catch(() => setList([])) }, [net])
  useEffect(() => {
    let live = true
    setP(undefined)
    priceIn(net, symbol, fiat).then((x) => live && setP(x)).catch(() => live && setP(null))
    return () => { live = false }
  }, [net, symbol, fiat])

  const es = lang === 'es'
  if (p === null || list.length === 0) return <span className="muted small">{es ? 'Reflector no tiene precio para este token.' : 'Reflector has no price for this token.'}</span>
  const pick = (c: string) => { setFiat(c); try { localStorage.setItem('laudo.fiat', c) } catch { /* ignore */ } }
  const n = (Number(units) / 1e7) * (p?.price ?? 0)
  const locale = es ? 'es-CL' : 'en-GB'
  return (
    <span className="local-value">
      {p === undefined ? <span className="spin" /> : <>≈ {n.toLocaleString(locale, { style: 'currency', currency: fiat, maximumFractionDigits: n < 100 ? 2 : 0 })}</>}{' '}
      <select aria-label={es ? 'Moneda' : 'Currency'} value={list.includes(fiat) ? fiat : 'USD'} onChange={(e) => pick(e.target.value)}>
        {list.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
      {p && (
        <span className="muted small" style={{ display: 'block' }}>
          {es ? 'Precio de Reflector, ' : 'Reflector price, '}
          {new Date(p.at * 1000).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })} UTC
        </span>
      )}
    </span>
  )
}
