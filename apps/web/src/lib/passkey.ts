import { PasskeyKit } from 'passkey-kit'
import { LocalStorageAdapter } from 'passkey-kit/storage'
import { Keypair, contract, type Transaction } from '@stellar/stellar-sdk'
import { config } from '../config'
import { fundedKeypair, submitCall } from './submit'

// Passkey Kit's canonical smart-wallet WASM (binver 1.1.0), installed on testnet and mainnet.
// See github.com/stellar/passkey-kit docs/deployments-2026-09-01.md.
const WALLET_WASM_HASH = '97ce047884106b1c6c3bb40b8973cc48db1c4dad95c9e20462bf2c701daa764e'

let kit: PasskeyKit | null = null
function getKit() {
  kit ??= new PasskeyKit({
    rpcUrl: config.rpcUrl,
    networkPassphrase: config.passphrase,
    walletWasmHash: WALLET_WASM_HASH,
    horizonUrl: 'https://horizon-testnet.stellar.org',
    storage: new LocalStorageAdapter(),
  })
  return kit
}

// ---- Fees -------------------------------------------------------------------
// A passkey wallet holds no XLM and cannot be a transaction source. Passkey Kit's
// hosted relayer only sponsors calls into the wallet itself, not calls to Laudo.
// On testnet, the browser keeps a throwaway account funded by friendbot to pay
// fees; the passkey still signs every authorization. On mainnet this is the job
// of a fee-sponsoring relayer (OpenZeppelin Relayer Channels behind a proxy that
// allows Laudo's functions), which is not set up here.
const FEE_KEY = 'laudo.feePayer'

export async function feePayer(): Promise<Keypair> {
  let secret: string | null = null
  try { secret = localStorage.getItem(FEE_KEY) } catch { /* storage blocked */ }
  const kp = await fundedKeypair(secret ? Keypair.fromSecret(secret) : undefined)
  if (!secret) { try { localStorage.setItem(FEE_KEY, kp.secret()) } catch { /* keep in memory */ } }
  return kp
}

export async function feePayerAddress() {
  return (await feePayer()).publicKey()
}

/** Create a passkey and a smart wallet secured by it. Returns the wallet address (C...). */
export async function createPasskeyWallet(name: string): Promise<string> {
  const k = getKit()
  const created = await k.createWallet('Laudo', name)
  const hash = await submitCall(created.signedTx, await feePayer())
  await k.confirmWalletCreation(created, hash)
  const { contractId } = await k.connectWallet({ keyId: created.keyIdBase64 })
  return contractId
}

/** Sign in with an existing passkey. Returns the wallet address (C...). */
export async function connectPasskeyWallet(): Promise<string> {
  const { contractId } = await getKit().connectWallet()
  return contractId
}

export function disconnectPasskey() {
  getKit().disconnect()
}

/** Sign the wallet's authorization entries in `tx` with the passkey. */
export async function signWithPasskey(tx: contract.AssembledTransaction<unknown>) {
  const k = getKit()
  const wallet = k.contractId
  if (!wallet) throw new Error('Sign in with your passkey first.')
  if (tx.needsNonInvokerSigningBy().includes(wallet)) await k.sign(tx)
}

/** Sign with the passkey, then submit with the fee account. */
export async function sendWithPasskey(tx: contract.AssembledTransaction<unknown>): Promise<string> {
  await signWithPasskey(tx)
  return submitCall(tx.built as Transaction, await feePayer())
}
