import { PasskeyKit } from 'passkey-kit'
import { LocalStorageAdapter } from 'passkey-kit/storage'
import { Keypair, Operation, TransactionBuilder, rpc, xdr, type Transaction } from '@stellar/stellar-sdk'
import type { contract } from '@laudo/client'
import { config } from '../config'

// Passkey Kit's canonical smart-wallet WASM (binver 1.1.0), installed on testnet and mainnet.
// See github.com/stellar/passkey-kit docs/deployments-2026-09-01.md.
const WALLET_WASM_HASH = '97ce047884106b1c6c3bb40b8973cc48db1c4dad95c9e20462bf2c701daa764e'

let kit: PasskeyKit | null = null
function getKit() {
  kit ??= new PasskeyKit({
    rpcUrl: config.rpcUrl,
    networkPassphrase: config.passphrase,
    walletWasmHash: WALLET_WASM_HASH,
    horizonUrl: config.network === 'testnet' ? 'https://horizon-testnet.stellar.org' : 'https://horizon.stellar.org',
    storage: new LocalStorageAdapter(),
  })
  return kit
}

const server = () => new rpc.Server(config.rpcUrl)

// ---- Fees -------------------------------------------------------------------
// A passkey wallet holds no XLM and cannot be a transaction source. Passkey Kit's
// hosted relayer only sponsors calls into the wallet itself, not calls to Laudo.
// On testnet, the browser keeps a throwaway account funded by friendbot to pay
// fees; the passkey still signs every authorization. On mainnet this is the job
// of a fee-sponsoring relayer (OpenZeppelin Relayer Channels behind a proxy that
// allows Laudo's functions), which is not set up here.
const FEE_KEY = 'laudo.feePayer'

async function feePayer(): Promise<Keypair> {
  if (config.network !== 'testnet') {
    throw new Error('Passkey voting pays fees through friendbot, which exists only on testnet.')
  }
  let secret: string | null = null
  try { secret = localStorage.getItem(FEE_KEY) } catch { /* storage blocked */ }
  const kp = secret ? Keypair.fromSecret(secret) : Keypair.random()
  if (!secret) { try { localStorage.setItem(FEE_KEY, kp.secret()) } catch { /* keep it in memory */ } }
  try {
    await server().getAccount(kp.publicKey())
  } catch {
    const r = await fetch(`https://friendbot.stellar.org/?addr=${kp.publicKey()}`)
    if (!r.ok) throw new Error('Could not fund the fee account from friendbot. Try again in a minute.')
  }
  return kp
}

export async function feePayerAddress() {
  return (await feePayer()).publicKey()
}

/** Re-wrap one host function and its (signed) auth entries in a transaction the fee account pays for. */
async function submitInvocation(envelopeXdr: string): Promise<string> {
  const inner = TransactionBuilder.fromXDR(envelopeXdr, config.passphrase) as Transaction
  const op = inner.operations[0]
  if (inner.operations.length !== 1 || op.type !== 'invokeHostFunction') {
    throw new Error('Expected one contract call to submit.')
  }
  const kp = await feePayer()
  const s = server()
  const tx = new TransactionBuilder(await s.getAccount(kp.publicKey()), {
    fee: '1000000',
    networkPassphrase: config.passphrase,
  })
    .addOperation(Operation.invokeHostFunction({ func: op.func, auth: (op.auth ?? []) as xdr.SorobanAuthorizationEntry[] }))
    .setTimeout(60)
    .build()
  const sim = await s.simulateTransaction(tx)
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error)
  const ready = rpc.assembleTransaction(tx, sim).build()
  ready.sign(kp)
  const sent = await s.sendTransaction(ready)
  if (sent.status === 'ERROR') throw new Error('The network rejected the transaction.')
  for (let i = 0; i < 30; i++) {
    const r = await s.getTransaction(sent.hash)
    if (r.status === rpc.Api.GetTransactionStatus.SUCCESS) return sent.hash
    if (r.status === rpc.Api.GetTransactionStatus.FAILED) throw new Error('The transaction failed on the network.')
    await new Promise((res) => setTimeout(res, 1000))
  }
  throw new Error('The network did not confirm the transaction in time.')
}

// ---- Wallet -----------------------------------------------------------------

/** Create a passkey and a smart wallet secured by it. Returns the wallet address (C...). */
export async function createPasskeyWallet(name: string): Promise<string> {
  const k = getKit()
  const created = await k.createWallet('Laudo', name)
  const hash = await submitInvocation(created.signedTx)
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

/** Sign the wallet's authorizations with the passkey, then submit with the fee account. */
export async function sendWithPasskey(tx: contract.AssembledTransaction<unknown>): Promise<string> {
  const k = getKit()
  const wallet = k.contractId
  if (!wallet) throw new Error('Sign in with your passkey first.')
  if (tx.needsNonInvokerSigningBy().includes(wallet)) await k.sign(tx)
  return submitInvocation(tx.built!.toXDR())
}
