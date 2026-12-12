import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { Keypair, contract } from '@stellar/stellar-sdk'
import { Client as LaudoClient } from '@laudo/client'
import { config } from '../config'
import { connect, signAuthEntry, signTransaction } from './wallet'
import { fundedKeypair, signAsKeypair } from './submit'

export type WalletKind = 'varial' | 'passkey' | 'demo' | ''
type Tx = contract.AssembledTransaction<unknown>

interface WalletState {
  address: string
  kind: WalletKind
  error: string
  busy: boolean
  connect: () => Promise<void>
  connectPasskey: () => Promise<void>
  createPasskey: (name: string) => Promise<void>
  useDemoKey: () => Promise<void>
  disconnect: () => void
  /** A Laudo client whose transactions this wallet can send. */
  laudo: () => Promise<LaudoClient>
  /** Sign this wallet's own authorization entries in a transaction someone else submits. */
  authorize: (tx: Tx) => Promise<void>
  /** Sign and submit; returns the transaction hash. */
  send: (tx: Tx) => Promise<string | undefined>
}

const noop = async () => {}
const Ctx = createContext<WalletState>({
  address: '', kind: '', error: '', busy: false,
  connect: noop, connectPasskey: noop, createPasskey: noop, useDemoKey: noop, disconnect: () => {},
  laudo: async () => laudoClient(''), authorize: noop, send: async () => undefined,
})

export function laudoClient(source: string, signer?: Partial<contract.ClientOptions>) {
  return new LaudoClient({
    contractId: config.laudoId,
    networkPassphrase: config.passphrase,
    rpcUrl: config.rpcUrl,
    publicKey: source || undefined,
    ...signer,
  })
}

const passkey = () => import('./passkey')
const DEMO_KEY = 'laudo.demoKey'

function loadDemoKey(): Keypair | null {
  try {
    const s = sessionStorage.getItem(DEMO_KEY)
    return s ? Keypair.fromSecret(s) : null
  } catch {
    return null
  }
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState('')
  const [kind, setKind] = useState<WalletKind>('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [demo, setDemo] = useState<Keypair | null>(null)

  const attempt = useCallback(async (k: WalletKind, get: () => Promise<string>) => {
    setError('')
    setBusy(true)
    try {
      setAddress(await get())
      setKind(k)
    } catch (e) {
      const m = (e as Error).message || String(e)
      setError(/NotAllowedError|cancel|abort/i.test(m) ? 'PASSKEY_CLOSED' : m)
    } finally {
      setBusy(false)
    }
  }, [])

  const value: WalletState = {
    address, kind, error, busy,
    connect: () => attempt('varial', connect),
    connectPasskey: () => attempt('passkey', async () => (await passkey()).connectPasskeyWallet()),
    createPasskey: (name) => attempt('passkey', async () => (await passkey()).createPasskeyWallet(name)),
    useDemoKey: () =>
      attempt('demo', async () => {
        const kp = await fundedKeypair(loadDemoKey() ?? undefined)
        try { sessionStorage.setItem(DEMO_KEY, kp.secret()) } catch { /* memory only */ }
        setDemo(kp)
        return kp.publicKey()
      }),
    disconnect: () => {
      if (kind === 'passkey') void passkey().then((p) => p.disconnectPasskey())
      setAddress('')
      setKind('')
      setDemo(null)
    },
    laudo: async () => {
      if (kind === 'passkey') return laudoClient(await (await passkey()).feePayerAddress())
      if (kind === 'demo' && demo) return laudoClient(demo.publicKey(), contract.basicNodeSigner(demo, config.passphrase))
      return laudoClient(address, { signTransaction: (x, o) => signTransaction(x, { ...o, address }) })
    },
    authorize: async (tx) => {
      if (kind === 'passkey') return (await passkey()).signWithPasskey(tx)
      if (kind === 'demo' && demo) return signAsKeypair(tx, demo)
      if (kind === 'varial' && tx.needsNonInvokerSigningBy().includes(address)) {
        await tx.signAuthEntries({ address, signAuthEntry: (e, o) => signAuthEntry(e, { ...o, address }) })
      }
    },
    send: async (tx) => {
      if (kind === 'passkey') return (await passkey()).sendWithPasskey(tx)
      const sent = await tx.signAndSend()
      return sent.sendTransactionResponse?.hash
    },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useWallet = () => useContext(Ctx)
