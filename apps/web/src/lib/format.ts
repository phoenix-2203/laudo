export const short = (a: string, n = 4) => (a.length > 2 * n + 3 ? `${a.slice(0, n)}…${a.slice(-n)}` : a)

/** Stellar assets use 7 decimals. */
export function amount(v: bigint | number | string, decimals = 7): string {
  const n = BigInt(v)
  const neg = n < 0n
  const abs = neg ? -n : n
  const base = 10n ** BigInt(decimals)
  const whole = abs / base
  const frac = abs % base
  const shown = frac.toString().padStart(decimals, '0').slice(0, 2).replace(/0+$/, '')
  const fracStr = shown ? '.' + shown : ''
  return `${neg ? '-' : ''}${whole.toLocaleString('en-US')}${fracStr}`
}

export const pct = (bps: number) => `${(bps / 100).toFixed(bps % 100 ? 1 : 0)}%`

export function when(unixSecs: number | bigint): string {
  const d = new Date(Number(unixSecs) * 1000)
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export function until(unixSecs: number | bigint, now = Date.now() / 1000): string {
  const s = Number(unixSecs) - now
  const a = Math.abs(s)
  const unit = a >= 86400 ? [Math.round(a / 86400), 'day'] : a >= 3600 ? [Math.round(a / 3600), 'hour'] : [Math.max(1, Math.round(a / 60)), 'minute']
  const txt = `${unit[0]} ${unit[1]}${unit[0] === 1 ? '' : 's'}`
  return s >= 0 ? `in ${txt}` : `${txt} ago`
}

export const isContract = (a: string) => a.startsWith('C')
export const isAccount = (a: string) => a.startsWith('G')

export async function sha256Hex(data: ArrayBuffer): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
