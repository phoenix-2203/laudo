import freighter from '@stellar/freighter-api'
import { config } from '../config'

/** Varial (formerly Freighter), Stellar's browser wallet. */
export async function connect(): Promise<string> {
  const ok = await freighter.isConnected()
  if (!ok.isConnected) throw new Error('VARIAL_MISSING')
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

export async function signAuthEntry(entry: string, opts?: { networkPassphrase?: string; address?: string }) {
  const res = await freighter.signAuthEntry(entry, {
    networkPassphrase: opts?.networkPassphrase ?? config.passphrase,
    address: opts?.address,
  })
  if (res.error) throw new Error(String(res.error))
  return { signedAuthEntry: res.signedAuthEntry as unknown as string, signerAddress: res.signerAddress }
}
