import { PasskeyKit } from 'passkey-kit'
import { LocalStorageAdapter } from 'passkey-kit/storage'
import { Keypair, contract, type Transaction } from '@stellar/stellar-sdk'
import { config } from '../config'
import { TransactionBuilder } from '@stellar/stellar-sdk'
import { relay, relayerAddress } from './api'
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
// Laudo's own relayer (deploy/server, when VITE_API_URL is set and it's up) pays the
// fee for calls into Laudo and for the wallet deploy; the passkey still signs every
// authorization, and the relayer can't sign one for anyone. Without it, the browser
// keeps a throwaway testnet account funded by Friendbot to pay fees.
const FEE_KEY = 'laudo.feePayer'

export async function feePayer(): Promise<Keypair> {
  let secret: string | null = null
  try { secret = localStorage.getItem(FEE_KEY) } catch { /* storage blocked */ }
  const kp = await fundedKeypair(secret ? Keypair.fromSecret(secret) : undefined)
  if (!secret) { try { localStorage.setItem(FEE_KEY, kp.secret()) } catch { /* keep in memory */ } }
  return kp
}

/** The account that pays fees: Laudo's relayer if it's up, else this browser's testnet account. */
export async function feePayerAddress() {
  return (await relayerAddress()) ?? (await feePayer()).publicKey()
}

/** Pay for one call whose authorizations are signed: through the relayer if it's up. */
async function pay(envelope: string | Transaction): Promise<string> {
  if (await relayerAddress()) {
    const x = typeof envelope === 'string' ? envelope : envelope.toXDR()
    return (await relay(x)).hash
  }
  return submitCall(typeof envelope === 'string' ? (TransactionBuilder.fromXDR(envelope, config.passphrase) as Transaction) : envelope, await feePayer())
}

/** Create a passkey and a smart wallet secured by it. Returns the wallet address (C...). */
export async function createPasskeyWallet(name: string): Promise<string> {
  const k = getKit()
  const created = await k.createWallet('Laudo', name)
  const hash = await pay(created.signedTx)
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

/** Sign with the passkey, then submit: the relayer pays the fee, or this browser's fee account. */
export async function sendWithPasskey(tx: contract.AssembledTransaction<unknown>): Promise<string> {
  await signWithPasskey(tx)
  return pay(tx.built as Transaction)
}
