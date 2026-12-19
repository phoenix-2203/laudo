// Laudo's optional server, for Stellar testnet. Everything here is a convenience: Laudo works
// without it, and nothing here can move anyone's money or decide a case.
//
//   GET  /health          what's running, the relayer's address and balance
//   POST /relay           { xdr }: pays the network fee for one call into Laudo (or a Passkey Kit
//                         wallet deploy), signed by passkeys; the relayer is only the fee payer
//   GET  /panels          panels platforms have published to reuse
//   POST /panels          publish one: returns { id, deleteToken }
//   DELETE /panels/:id    with header X-Delete-Token
//   GET  /cases           the keeper's index of every case (the keeper runs every minute here)
//
// The relayer's key is made on the server and never leaves it (LAUDO_DATA/relayer.secret).
// On testnet Friendbot funds it.
import http from 'node:http'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Horizon, Keypair, Operation, TransactionBuilder, rpc } from '@stellar/stellar-sdk'
import { cleanPanel, panelProblems, relayRefusal, usesSourceAuth } from './rules.mjs'

const PORT = Number(process.env.PORT || 8797)
const DATA = process.env.LAUDO_DATA || '/var/lib/laudo'
const LAUDO = process.env.LAUDO_ID || 'CASDIJ7I7EWWUJMDA32PHAHDWBYCIUL5DVKWCKTY2LCK2IUUDFLE2R65'
const WALLET_WASM = '97ce047884106b1c6c3bb40b8973cc48db1c4dad95c9e20462bf2c701daa764e'
const PASS = 'Test SDF Network ; September 2015'
const RPC = new rpc.Server(process.env.RPC_URL || 'https://soroban-testnet.stellar.org')
const HORIZON = new Horizon.Server('https://horizon-testnet.stellar.org')
const ORIGINS = (process.env.ORIGINS || 'https://phoenix-2203.github.io,http://localhost:5173,http://localhost:4173').split(',')
const MAX_FEE = 50_000_000n // 5 XLM per relayed call at most (a wallet deploy costs about 1.1)
const MAX_PANELS = 300

mkdirSync(DATA, { recursive: true })

// ---- relayer key ------------------------------------------------------------
const SECRET = join(DATA, 'relayer.secret')
if (!existsSync(SECRET)) { writeFileSync(SECRET, Keypair.random().secret() + '\n', { mode: 0o600 }) }
chmodSync(SECRET, 0o600)
const relayer = Keypair.fromSecret(readFileSync(SECRET, 'utf8').trim())
let balance = 0
async function topUp() {
  try {
    const a = await HORIZON.loadAccount(relayer.publicKey())
    balance = Number(a.balances.find((b) => b.asset_type === 'native')?.balance ?? 0)
  } catch { balance = 0 }
  if (balance < 1000) {
    const r = await fetch(`https://friendbot.stellar.org/?addr=${relayer.publicKey()}`).catch(() => null)
    if (r?.ok) balance += 10_000
    else if (balance === 0) {
      // An existing account can't be re-funded by Friendbot; fund a fresh one and merge it in.
      const kp = Keypair.random()
      const f = await fetch(`https://friendbot.stellar.org/?addr=${kp.publicKey()}`).catch(() => null)
      if (f?.ok) {
        const src = await HORIZON.loadAccount(kp.publicKey())
        const tx = new TransactionBuilder(src, { fee: '1000', networkPassphrase: PASS }).addOperation(Operation.accountMerge({ destination: relayer.publicKey() })).setTimeout(60).build()
        tx.sign(kp)
        await HORIZON.submitTransaction(tx).catch(() => null)
      }
    }
  }
}
await topUp()
setInterval(() => void topUp(), 10 * 60_000)

// One relayed call at a time, so the relayer's sequence number never collides.
let queue = Promise.resolve()
const serial = (f) => (queue = queue.then(f, f))

async function relay(envelopeXdr) {
  let inner
  try { inner = TransactionBuilder.fromXDR(envelopeXdr, PASS) } catch { throw httpError(400, 'That isn’t a Stellar transaction.') }
  if (!inner.operations || inner.operations.length !== 1) throw httpError(400, 'Only one contract call can be relayed.')
  const op = inner.operations[0]
  const no = relayRefusal(op, { laudo: LAUDO, walletWasm: WALLET_WASM })
  if (no) throw httpError(403, no)
  return serial(async () => {
    const tx = new TransactionBuilder(await RPC.getAccount(relayer.publicKey()), { fee: '100', networkPassphrase: PASS })
      .addOperation(Operation.invokeHostFunction({ func: op.func, auth: op.auth ?? [] }))
      .setTimeout(90)
      .build()
    const sim = await RPC.simulateTransaction(tx)
    if (rpc.Api.isSimulationError(sim)) throw httpError(422, sim.error.split('\n')[0].slice(0, 300))
    if (BigInt(sim.minResourceFee) > MAX_FEE) throw httpError(403, `That call costs more than the relayer pays for (${sim.minResourceFee} stroops).`)
    const ready = rpc.assembleTransaction(tx, sim).build()
    // Simulation fills in auth the call didn't bring; never let that be the relayer's own.
    if (usesSourceAuth(ready.operations[0].auth)) throw httpError(403, 'The relayer never authorizes a call itself.')
    ready.sign(relayer)
    const sent = await RPC.sendTransaction(ready)
    if (sent.status === 'ERROR') throw httpError(422, 'The network rejected the transaction.')
    const done = await RPC.pollTransaction(sent.hash, { attempts: 40 })
    if (done.status !== 'SUCCESS') throw httpError(422, 'The transaction failed on the network.')
    return { hash: sent.hash }
  })
}

// ---- panels -----------------------------------------------------------------
const PANELS = join(DATA, 'panels.json')
const readPanels = () => { try { return JSON.parse(readFileSync(PANELS, 'utf8')) } catch { return [] } }
const writePanels = (l) => { writeFileSync(PANELS + '.tmp', JSON.stringify(l, null, 1)); renameSync(PANELS + '.tmp', PANELS) }
const sha = (s) => createHash('sha256').update(s).digest('hex')
const publicPanel = ({ tokenHash, ...p }) => p

// ---- limits -----------------------------------------------------------------
const hits = new Map()
function allow(ip, bucket, n, perMs) {
  const k = `${bucket}:${ip}`, now = Date.now()
  const l = (hits.get(k) ?? []).filter((t) => now - t < perMs)
  if (l.length >= n) return false
  l.push(now); hits.set(k, l)
  return true
}
setInterval(() => hits.clear(), 3_600_000)
// Per visitor, and for everyone together: requests through Vercel can share one address, and a
// header naming the visitor can be forged by a direct caller, so the shared cap is the real bound.
const allowBoth = (ip, bucket, n, all, perMs) => allow(ip, bucket, n, perMs) && allow('*', bucket, all, perMs)

// ---- http -------------------------------------------------------------------
const httpError = (status, message) => Object.assign(new Error(message), { status })
const started = new Date().toISOString()

async function body(req, max = 64_000) {
  let s = ''
  for await (const c of req) { s += c; if (s.length > max) throw httpError(413, 'Too large.') }
  try { return JSON.parse(s || '{}') } catch { throw httpError(400, 'Send JSON.') }
}

async function handle(req, res, ip) {
  const url = new URL(req.url, 'http://x')
  const path = url.pathname.replace(/\/+$/, '') || '/'
  if (req.method === 'GET' && (path === '/health' || path === '/')) {
    const cases = join(DATA, 'cases.json')
    return {
      ok: true, network: 'testnet', laudo: LAUDO, started,
      relayer: { address: relayer.publicKey(), balanceXlm: Math.floor(balance) },
      panels: readPanels().length,
      keeper: existsSync(cases) ? { lastRun: statSync(cases).mtime.toISOString(), cases: JSON.parse(readFileSync(cases, 'utf8')).cases?.length ?? 0 } : null,
    }
  }
  if (req.method === 'POST' && path === '/relay') {
    if (!allowBoth(ip, 'relay', 30, 300, 60_000)) throw httpError(429, 'Too many requests; try again in a minute.')
    const { xdr } = await body(req)
    if (typeof xdr !== 'string') throw httpError(400, 'Send { xdr }.')
    return relay(xdr)
  }
  if (req.method === 'GET' && path === '/panels') return { panels: readPanels().map(publicPanel) }
  if (req.method === 'POST' && path === '/panels') {
    if (!allowBoth(ip, 'panels', 5, 60, 3_600_000)) throw httpError(429, 'Five panels an hour at most; try again later.')
    const p = await body(req, 8_000)
    const bad = panelProblems(p)
    if (bad.length) throw httpError(400, `That panel isn’t valid: ${bad.join(', ')}.`)
    const l = readPanels()
    if (l.length >= MAX_PANELS) throw httpError(507, 'The panel list is full.')
    const token = randomBytes(24).toString('base64url')
    const entry = { id: randomUUID(), createdAt: new Date().toISOString(), ...cleanPanel(p), tokenHash: sha(token) }
    writePanels([entry, ...l])
    return { id: entry.id, deleteToken: token }
  }
  const del = path.match(/^\/panels\/([0-9a-f-]{36})$/)
  if (req.method === 'DELETE' && del) {
    const l = readPanels()
    const p = l.find((x) => x.id === del[1])
    if (!p) throw httpError(404, 'No such panel.')
    if (p.tokenHash !== sha(String(req.headers['x-delete-token'] ?? ''))) throw httpError(403, 'Wrong delete token.')
    writePanels(l.filter((x) => x.id !== del[1]))
    return { deleted: del[1] }
  }
  if (req.method === 'GET' && path === '/cases') {
    try { return JSON.parse(readFileSync(join(DATA, 'cases.json'), 'utf8')) } catch { throw httpError(503, 'The keeper hasn’t run yet.') }
  }
  throw httpError(404, 'Not found.')
}

http.createServer(async (req, res) => {
  const origin = req.headers.origin
  if (origin && ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Delete-Token')
  }
  if (req.method === 'OPTIONS') { res.writeHead(204).end(); return }
  // Behind Caddy on the same machine. Through Vercel, Caddy sees Vercel's address, so prefer the
  // visitor Vercel names; per-visitor limits are a courtesy, the shared caps are the bound.
  const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
  const first = (h) => String(req.headers[h] ?? '').split(',')[0].trim()
  const ip = (local && (first('x-vercel-forwarded-for') || first('x-real-ip') || first('x-forwarded-for'))) || req.socket.remoteAddress
  try {
    const out = await handle(req, res, ip)
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(out))
  } catch (e) {
    const status = e.status ?? 500
    if (status === 500) console.error(e)
    res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: status === 500 ? 'Something went wrong on the server.' : e.message }))
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Laudo server on 127.0.0.1:${PORT}, relayer ${relayer.publicKey()}`))
