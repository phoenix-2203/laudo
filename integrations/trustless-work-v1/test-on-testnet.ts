// End-to-end check of laudo.ts on Stellar testnet, the way an app uses it.
//   npx tsx test-on-testnet.ts
// Creates two Trustless Work v1 escrows (testnet XLM) with Laudo as resolver,
// passes the terms between signers as JSON (as separate devices would), then:
//   A. sealed offers that overlap settle at the midpoint;
//   B. evidence, a 2-of-3 panel verdict, payout by a bystander.
// Needs the stellar CLI with testnet identities (created if missing).
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { Keypair, contract } from '@stellar/stellar-sdk'
import {
  EXPLORER, LAUDO_ID, NETWORK_PASSPHRASE, RPC_URL, type Signer,
  fileEvidence, getCase, hasTerms, newSalt, openCase, payOut, revealOffer, sealOffer,
  signTerms, split, startTerms, submitTerms, vote,
} from './laudo.ts'

const V1_WASM = '7c3f7b2af92ad86092708b23babf80f9e1308d7f3ce18b703b9499192ecc934b'
const AMOUNT = 100_000_000n
const cli = (...a: string[]) => execFileSync('stellar', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const kp = (n: string) => {
  try { cli('keys', 'public-key', n) } catch { cli('keys', 'generate', n, '--network', 'testnet', '--fund') }
  return Keypair.fromSecret(cli('keys', 'secret', n))
}
const signer = (n: string): Signer => {
  const k = kp(n)
  return { address: k.publicKey(), ...contract.basicNodeSigner(k, NETWORK_PASSPHRASE) }
}
const [platform, company, researcher, p1, p2, p3, bystander] =
  ['platform', 'client', 'freelancer', 'panel1', 'panel2', 'panel3', 'bystander'].map(signer)
const xlm = cli('contract', 'id', 'asset', '--asset', 'native', '--network', 'testnet')
const tx = (h: string) => `${EXPLORER}/tx/${h}`
const wait = (s: number) => new Promise((r) => setTimeout(r, s * 1000))
const escrowClient = (id: string, s: Signer) =>
  contract.Client.from({ contractId: id, rpcUrl: RPC_URL, networkPassphrase: NETWORK_PASSPHRASE, publicKey: s.address, signTransaction: s.signTransaction }) as Promise<any>
const send = async (t: any) => { const r = await t.signAndSend(); return r.sendTransactionResponse?.hash as string }
const unwrap = (r: any) => (r?.unwrap ? r.unwrap() : r)
const balance = async (who: string) => unwrap((await (await escrowClient(xlm, bystander)).balance({ id: who })).result) as bigint

/** What the app does: create a v1 escrow with Laudo as resolver, collect terms signatures, fund, dispute, open. */
async function bounty(name: string, evidenceSecs: number, voteSecs: number) {
  const esc = cli('contract', 'deploy', '--wasm-hash', V1_WASM, '--source', 'deployer', '--network', 'testnet')
  console.log(`\n== ${name}: v1 escrow ${esc}`)
  await send(await (await escrowClient(esc, platform)).initialize_escrow({
    escrow_properties: {
      engagement_id: name, title: `Bug bounty ${name}`, description: 'Checkout API',
      roles: { approver: company.address, service_provider: researcher.address, platform: platform.address,
        release_signer: company.address, dispute_resolver: LAUDO_ID, receiver: researcher.address },
      amount: AMOUNT, platform_fee: 0,
      milestones: [{ description: 'Valid bug report', status: 'Pending', evidence: '', approved: false }],
      flags: { disputed: false, released: false, resolved: false }, trustline: { address: xlm }, receiver_memo: 0,
    },
  }))

  // Terms: platform starts, JSON travels to the company, then the researcher, then back.
  let s = await startTerms(platform, esc, {
    panel: [p1.address, p2.address, p3.address], quorum: 2, evidenceSecs, voteSecs,
    defaultSplit: split({ [company.address]: 10_000, [researcher.address]: 0 }),
  })
  console.log(`   terms prepared; must sign: ${s.mustSign.map((a) => a.slice(0, 6)).join(', ')}`)
  s = await signTerms(JSON.parse(JSON.stringify(s.json)), company)
  s = await signTerms(s.json, researcher)
  const reg = await submitTerms(s.json, platform)
  console.log(`   terms signed by platform, company and researcher: ${tx(reg)}  (hasTerms ${await hasTerms(esc)})`)

  const asCompany = await escrowClient(esc, company)
  await send(await asCompany.fund_escrow({ signer: company.address, expected_escrow: unwrap((await asCompany.get_escrow()).result), amount: AMOUNT }))
  await send(await asCompany.dispute_escrow({ signer: company.address }))
  const open = await openCase(esc, bystander)
  console.log(`   funded 10 XLM, disputed, case opened: ${tx(open)}`)
  return esc
}

// A. Offers
const a = await bounty('BB-004a', 60, 60)
{
  const sc = newSalt(), sr = newSalt()
  await sealOffer(a, company, 7000, sc)
  await sealOffer(a, researcher, 6000, sr)
  const before = await balance(researcher.address)
  await revealOffer(a, company, 7000, sc)
  const h = await revealOffer(a, researcher, 6000, sr)
  const c = await getCase(a)
  console.log(`   offers 70% / 60% -> ${c?.outcome}: researcher +${Number((await balance(researcher.address)) - before) / 1e7} XLM ${tx(h)}`)
  if (c?.outcome !== 'Settled') throw new Error('offers did not settle')
}

// B. Panel
const b = await bounty('BB-004b', 70, 900)
{
  await fileEvidence(b, company, 'ipfs://cannot-reproduce', createHash('sha256').update('cannot-reproduce').digest())
  await fileEvidence(b, researcher, 'ipfs://poc', createHash('sha256').update('poc').digest())
  const c0 = await getCase(b)
  const ms = c0!.evidenceDeadline * 1000 + 8000 - Date.now()
  if (ms > 0) { console.log(`   waiting ${Math.ceil(ms / 1000)} s for the evidence window…`); await wait(ms / 1000) }
  const verdict = split({ [researcher.address]: 8000, [company.address]: 2000 })
  await vote(b, p1, verdict, 'ipfs://reason-1')
  await vote(b, p3, verdict, 'ipfs://reason-3')
  const before = await balance(researcher.address)
  const h = await payOut(b, bystander)
  const c = await getCase(b)
  console.log(`   2 of 3 voted 80/20, bystander paid out -> ${c?.outcome}: researcher +${Number((await balance(researcher.address)) - before) / 1e7} XLM ${tx(h)}`)
  if (c?.outcome !== 'PanelDecision') throw new Error('panel decision not paid')
}
console.log('\nlaudo.ts works end to end on testnet.')
