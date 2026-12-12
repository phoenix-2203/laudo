import { Keypair, Operation, TransactionBuilder, contract, rpc, xdr, type Transaction } from '@stellar/stellar-sdk'
import { config } from '../config'
import { server } from './chain'

/**
 * Submit the one contract call in `envelopeXdr`, with whatever authorization
 * entries it already carries (signed by passkeys, wallets or bots), from
 * `payer`'s account. Re-simulates with signatures enforced so the resource
 * footprint includes signature checks. Returns the transaction hash.
 */
export async function submitCall(envelope: string | Transaction, payer: Keypair): Promise<string> {
  // Pass the decoded Transaction when you can: the SDK's signAuthEntries writes
  // signed entries into the decoded operation, not into its XDR.
  const inner = typeof envelope === 'string' ? (TransactionBuilder.fromXDR(envelope, config.passphrase) as Transaction) : envelope
  const op = inner.operations[0]
  if (inner.operations.length !== 1 || op.type !== 'invokeHostFunction') throw new Error('Expected one contract call.')
  const s = server('testnet')
  const tx = new TransactionBuilder(await s.getAccount(payer.publicKey()), { fee: '2000000', networkPassphrase: config.passphrase })
    .addOperation(Operation.invokeHostFunction({ func: op.func, auth: (op.auth ?? []) as xdr.SorobanAuthorizationEntry[] }))
    .setTimeout(90)
    .build()
  const sim = await s.simulateTransaction(tx)
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error)
  const ready = rpc.assembleTransaction(tx, sim).build()
  ready.sign(payer)
  return sendAndWait(ready)
}

export async function sendAndWait(tx: Transaction): Promise<string> {
  const s = server('testnet')
  const sent = await s.sendTransaction(tx)
  if (sent.status === 'ERROR') throw new Error('The network rejected the transaction.')
  for (let i = 0; i < 40; i++) {
    const r = await s.getTransaction(sent.hash)
    if (r.status === rpc.Api.GetTransactionStatus.SUCCESS) return sent.hash
    if (r.status === rpc.Api.GetTransactionStatus.FAILED) throw new Error('The transaction failed on the network.')
    await new Promise((res) => setTimeout(res, 1000))
  }
  throw new Error('The network did not confirm the transaction in time.')
}

/** Sign the auth entries a keypair owns in an assembled transaction. */
export async function signAsKeypair(t: contract.AssembledTransaction<unknown>, kp: Keypair) {
  if (t.needsNonInvokerSigningBy().includes(kp.publicKey())) {
    await t.signAuthEntries({ address: kp.publicKey(), ...contract.basicNodeSigner(kp, config.passphrase) })
  }
}

/** A testnet account funded by friendbot. */
export async function fundedKeypair(existing?: Keypair): Promise<Keypair> {
  const kp = existing ?? Keypair.random()
  try {
    await server('testnet').getAccount(kp.publicKey())
  } catch {
    const r = await fetch(`https://friendbot.stellar.org/?addr=${kp.publicKey()}`)
    if (!r.ok) throw new Error('Friendbot could not fund a testnet account. Try again in a minute.')
  }
  return kp
}
