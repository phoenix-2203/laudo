import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Net } from '../config'
import { isContractId } from '../lib/chain'
import { useT } from '../lib/i18n'

export function CheckForm({ initial = '', initialNet = 'mainnet' as Net }) {
  const { t } = useT()
  const nav = useNavigate()
  const [id, setId] = useState(initial)
  const [net, setNet] = useState<Net>(initialNet)
  const [bad, setBad] = useState(false)
  const go = (e: FormEvent) => {
    e.preventDefault()
    const v = id.trim()
    if (!isContractId(v)) return setBad(true)
    nav(`/case/${net}/${v}`)
  }
  return (
    <form onSubmit={go} className="stack" style={{ ['--gap' as string]: '12px' }}>
      <div className="seg" role="group" aria-label="Network">
        {(['mainnet', 'testnet'] as Net[]).map((n) => (
          <button key={n} type="button" aria-pressed={net === n} onClick={() => setNet(n)}>{t(`net.${n}`)}</button>
        ))}
      </div>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <label className="sr" htmlFor="escrow-id">{t('check.placeholder')}</label>
        <input id="escrow-id" className="mono" placeholder={t('check.placeholder')} value={id} spellCheck={false}
          onChange={(e) => { setId(e.target.value); setBad(false) }} aria-invalid={bad} />
        <button className="btn">{t('check.go')}</button>
      </div>
      {bad && <p className="error small" role="alert">{t('check.bad')}</p>}
    </form>
  )
}
