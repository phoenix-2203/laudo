import freighter from '@stellar/freighter-api'
import { config } from '../config'

/** Varial (formerly Freighter) wallet. Passkey smart wallets are planned; see the README. */
export async function connect(): Promise<string> {
  const ok = await freighter.isConnected()
  if (!ok.isConnected) throw new Error('No Varial wallet found. Install Varial (formerly Freighter) from varialwallet.com, then reload this page.')
  const res = await freighter.requestAccess()
  if (res.error) throw new Error(String(res.error))
  return res.address
}

export async function signTransaction(xdr: string, opts?: { networkPassphrase?: string; address?: string }) {
  const res = await freighter.signTransaction(xdr, {
    networkPassphrase: opts?.networkPassphrase ?? config.passphrase,
    address: opts?.address,
  })
  if (res.error) throw new Error(String(res.error))
  return { signedTxXdr: res.signedTxXdr, signerAddress: res.signerAddress }
}
