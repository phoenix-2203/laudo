import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Address, Contract, Keypair, Operation, nativeToScVal, xdr } from '@stellar/stellar-sdk'
import { panelProblems, relayRefusal, usesSourceAuth } from './rules.mjs'

const LAUDO = 'CASDIJ7I7EWWUJMDA32PHAHDWBYCIUL5DVKWCKTY2LCK2IUUDFLE2R65'
const WASM = '97ce047884106b1c6c3bb40b8973cc48db1c4dad95c9e20462bf2c701daa764e'
const rules = { laudo: LAUDO, walletWasm: WASM }
const call = (id, auth = []) => {
  const o = new Contract(id).call('execute', new Address(LAUDO).toScVal(), nativeToScVal(0, { type: 'u32' }))
  const body = o.body().invokeHostFunctionOp()
  return { type: 'invokeHostFunction', func: body.hostFunction(), auth }
}
const addrAuth = () => new xdr.SorobanAuthorizationEntry({
  credentials: xdr.SorobanCredentials.sorobanCredentialsAddress(new xdr.SorobanAddressCredentials({
    address: new Address(Keypair.random().publicKey()).toScAddress(), nonce: xdr.Int64.fromString('1'), signatureExpirationLedger: 1, signature: xdr.ScVal.scvVoid() })),
  rootInvocation: new xdr.SorobanAuthorizedInvocation({ function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(call(LAUDO).func.invokeContract()), subInvocations: [] }),
})
const sourceAuth = () => new xdr.SorobanAuthorizationEntry({ credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(), rootInvocation: addrAuth().rootInvocation() })

test('relays a call to Laudo with address auth', () => assert.equal(relayRefusal(call(LAUDO, [addrAuth()]), rules), null))
test('refuses a call to any other contract', () => assert.match(relayRefusal(call('CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC'), rules), /only pays for calls to Laudo/))
test('refuses an auth entry that would count as the relayer', () => assert.match(relayRefusal(call(LAUDO, [sourceAuth()]), rules), /own address/))
test('refuses a payment', () => assert.ok(relayRefusal(Operation.payment, rules)))
test('panels follow the contract rules', () => {
  const m = [1, 2, 3].map(() => Keypair.random().publicKey())
  const ok = { name: 'Design disputes', members: m, quorum: 2, evidenceDays: 3, voteDays: 7, defaultToProvider: 50 }
  assert.deepEqual(panelProblems(ok), [])
  assert.ok(panelProblems({ ...ok, quorum: 1 }).includes('quorum'))
  assert.ok(panelProblems({ ...ok, name: 'see https://x.y' }).includes('name'))
  assert.ok(panelProblems({ ...ok, members: [m[0], m[0]] }).includes('duplicate'))
})

test('spots auth that simulation would fill in as the relayer itself', () => {
  assert.equal(usesSourceAuth([addrAuth()]), false)
  assert.equal(usesSourceAuth([]), false)
  assert.equal(usesSourceAuth(undefined), false)
  assert.equal(usesSourceAuth([addrAuth(), sourceAuth()]), true)
})
