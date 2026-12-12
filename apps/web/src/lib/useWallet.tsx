import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import type { contract } from '@laudo/client'
import { connect } from './wallet'
import { laudo } from './stellar'

type Kind = 'varial' | 'passkey' | ''

interface WalletState {
  address: string
  kind: Kind
  error: string
  busy: boolean
  connect: () => Promise<void>
  connectPasskey: () => Promise<void>
  createPasskey: (name: string) => Promise<void>
  disconnect: () => void
  /** A Laudo client whose transactions this wallet can send. */
  client: () => Promise<ReturnType<typeof laudo>>
  /** Sign and submit; returns the transaction hash. */
  send: (tx: contract.AssembledTransaction<unknown>) => Promise<string | undefined>
}

const noop = async () => {}
const Ctx = createContext<WalletState>({
  address: '', kind: '', error: '', busy: false, connect: noop, connectPasskey: noop, createPasskey: noop,
  disconnect: () => {}, client: async () => laudo(), send: async () => undefined,
})

// Passkey Kit is loaded only when someone uses a passkey.
const passkey = () => import('./passkey')

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState('')
  const [kind, setKind] = useState<Kind>('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const attempt = useCallback(async (k: Kind, get: () => Promise<string>) => {
    setError('')
    setBusy(true)
    try {
      setAddress(await get())
      setKind(k)
    } catch (e) {
      const m = (e as Error).message || String(e)
      setError(/NotAllowedError|cancel|abort/i.test(m) ? 'The passkey prompt was closed. Try again when ready.' : m)
    } finally {
      setBusy(false)
    }
  }, [])

  const value: WalletState = {
    address, kind, error, busy,
    connect: () => attempt('varial', connect),
    connectPasskey: () => attempt('passkey', async () => (await passkey()).connectPasskeyWallet()),
    createPasskey: (name) => attempt('passkey', async () => (await passkey()).createPasskeyWallet(name)),
    disconnect: () => {
      if (kind === 'passkey') void passkey().then((p) => p.disconnectPasskey())
      setAddress('')
      setKind('')
    },
    client: async () => (kind === 'passkey' ? laudo(await (await passkey()).feePayerAddress()) : laudo(address)),
    send: async (tx) => {
      if (kind === 'passkey') return (await passkey()).sendWithPasskey(tx)
      const sent = await tx.signAndSend()
      return sent.sendTransactionResponse?.hash
    },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useWallet = () => useContext(Ctx)
