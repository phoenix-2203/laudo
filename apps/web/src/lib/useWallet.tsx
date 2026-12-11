import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { connect } from './wallet'

interface WalletState { address: string; error: string; connect: () => Promise<void>; disconnect: () => void }
const Ctx = createContext<WalletState>({ address: '', error: '', connect: async () => {}, disconnect: () => {} })

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState('')
  const [error, setError] = useState('')
  const doConnect = useCallback(async () => {
    setError('')
    try { setAddress(await connect()) } catch (e) { setError((e as Error).message) }
  }, [])
  return <Ctx.Provider value={{ address, error, connect: doConnect, disconnect: () => setAddress('') }}>{children}</Ctx.Provider>
}

export const useWallet = () => useContext(Ctx)
