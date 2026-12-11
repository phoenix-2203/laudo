import { short } from '../lib/format'
import { useWallet } from '../lib/useWallet'

export function WalletButton() {
  const w = useWallet()
  if (w.address) {
    return <button className="btn on-baize" onClick={w.disconnect} title={`Connected: ${w.address}. Click to disconnect.`}>{short(w.address, 4)}</button>
  }
  return (
    <>
      <button className="btn on-baize" onClick={w.connect}>Connect wallet</button>
      {w.error && <span className="net" role="alert" style={{ color: '#f2b8bf', maxWidth: 260 }}>{w.error}</span>}
    </>
  )
}
