<p><img src="docs/brand/wordmark-on-light.png" alt="Laudo" width="300"></p>

**English** · [Español](README.es.md)

[![CI](https://github.com/phoenix-2203/laudo/actions/workflows/ci.yml/badge.svg)](https://github.com/phoenix-2203/laudo/actions/workflows/ci.yml)
![Stellar testnet: live](https://img.shields.io/badge/Stellar%20testnet-live-8FD1AE)
![Contract tests: 24 passing](https://img.shields.io/badge/contract%20tests-24%20passing-success)
![Judge check: 40/40](https://img.shields.io/badge/judge%20check-40%2F40-success)
[![License: MIT](https://img.shields.io/badge/License-MIT-B9A6F2.svg)](LICENSE)

**For platforms on Trustless Work: let the two sides settle an escrow dispute, or let a panel decide. No single key decides.**

Today every dispute on a Trustless Work escrow is decided by one address, the dispute resolver, alone. Laudo is a
Soroban contract you name as that resolver instead. When a client and a freelancer disagree, each first seals an offer;
if the offers overlap, Laudo pays the midpoint at once. If not, each side files evidence and a panel that both of them
signed for votes on a split. If nobody acts, the default split they agreed at the start is paid. No single key can move
the money, the escrow never freezes, and Trustless Work's code doesn't change.

- **Try it live, about 3 minutes, no wallet needed:** https://uselaudo.vercel.app/#/try (also at
  https://phoenix-2203.github.io/laudo/#/try). Sign in with a passkey and run a real case on Stellar testnet, ending any
  of three ways; Laudo's relayer pays the fees.
- **Demo video (2:30):** [watch on YouTube](https://youtu.be/CCyoaDT4xp0)
- **Pitch deck (8 slides, PDF):** [docs/Laudo-pitch-deck.pdf](docs/Laudo-pitch-deck.pdf)
- **Check every claim in one command** (read-only, no wallet, about 20 seconds):
  `cd scripts/testnet && npm ci && node judge-check.mjs` passes 39 of 39. Run `stellar contract build` first and it
  also checks that your own build matches the deployed contract byte for byte: 40 of 40.
- **Every case so far:** [History](https://uselaudo.vercel.app/#/history) lists each Laudo case on testnet, read
  from the chain, with its outcome, its split and a filter for one wallet. The keeper keeps an index of every case on
  the [`data`](https://github.com/phoenix-2203/laudo/blob/data/cases.json) branch, so none drop off after testnet's week of events.
- **One real case, every transaction linked:** [a passkey wallet's case, decided by the panel](#a-real-case-step-by-step)
- **Run records:** [`docs/runs/`](docs/runs/): all three endings from the live site, and all four Trustless Work escrow builds.
- **For developers:** [Add Laudo to your escrows](https://uselaudo.vercel.app/#/builders), one field on the escrow plus
  terms both sides sign once, with panels you can save and share.
- **The keeper:** closes every ready case on testnet every minute from Laudo's server, with a GitHub job as a backup
  ([runs](https://github.com/phoenix-2203/laudo/actions/workflows/keeper.yml)).

Built for **Build Your Bridge** (Stellar Chile, Stellar Türkiye and Rise In), track **Open / Builder Tools**. Ecosystem
tools used: **Trustless Work**, **Passkey Kit / Smart Wallets** and **Reflector**.

![Laudo's home page: the headline "Settle it between you. Or let a panel decide." beside a real testnet case decided by the panel, 3 XLM to the client and 7 XLM to the freelancer](docs/screens/home.png)

---

## Contents

[The problem](#the-problem) · [How it works](#how-it-works) · [A real case, step by step](#a-real-case-step-by-step) ·
[What makes Laudo different](#what-makes-laudo-different) · [How it compares](#how-it-compares) ·
[Use cases](#use-cases) · [When money moves](#when-money-moves) · [How it uses Stellar tools](#how-it-uses-stellar-tools) ·
[Live on testnet](#live-on-testnet) · [Hackathon requirements](#hackathon-requirements) · [Screens](#screens) ·
[What has been verified](#what-has-been-verified) · [Trust model and limits](#trust-model-and-limits) ·
[Architecture](#architecture) · [Run it](#run-it) · [Roadmap](#roadmap) · [Team](#team) · [Licence](#licence)

---

## The problem

A freelancer delivers, the client disputes, and the money sits in a Trustless Work escrow. From that moment one address
decides where every unit goes. Trustless Work's documentation describes the dispute resolver as
[the only address authorized to intervene](https://docs.trustlesswork.com/trustless-work/introduction/technology-overview/escrow-lifecycle/dispute-resolution)
once a dispute is raised.

We read every Trustless Work escrow on Stellar mainnet that has paid Trustless Work a fee, 904 escrows as of
12 December 2026 ([how](scripts/scan/README.md)):

- **164** are between two different parties, set up to hold **52,989 USDC** in all.
- **All 164 name exactly one dispute resolver.** Across them there are only 9 resolver addresses.
- In **110** of them, the resolver is the same address that gets paid.
- **10** disputes have been resolved on mainnet, each by that one key.

That leaves three ways for a dispute to go wrong:

- **One key decides.** If it is lost, the money is stuck; if it leaks, the money is gone. Compromised private keys at
  centralized services were 88% of stolen crypto in Q1 2025
  ([Chainalysis, via The Block](https://www.theblock.co/amp/post/382477/crypto-hack-2025-chainalysis)).
- **Being heard isn't free.** On a big freelance platform, arbitration goes to an outside company and the two sides
  split its fee ([Upwork's help page](https://support.upwork.com/hc/en-us/articles/14044146250259)). The average unpaid freelancer loses about
  [$6,000 a year](https://blog.freelancersunion.org/2015/12/10/costs-nonpayment/), 13% of income.
- **Nobody acts, nothing moves.** The escrow has no deadline for its resolver, so a resolver who never shows up leaves
  the funds locked.

### What builders are asking for

Teams building on Trustless Work have raised the same gap in public GitHub issues:

| Issue | What it says | Status |
|---|---|---|
| [Thalos-Infrastructure/ThalosFrontend#214](https://github.com/Thalos-Infrastructure/ThalosFrontend/issues/214) | Thalos, a platform built on Trustless Work, noted in October that Trustless Work only executes what the resolver signs, and proposed a 24–48 hour window where both sides propose a split, then a panel of 3 outside reviewers with quorum and a time limit, then a written fallback, with the resolver only carrying out the result. | Open, since 19 Oct 2026 |
| [trustlesswork-smart-contract-stellar#132](https://github.com/Trustless-Work/trustlesswork-smart-contract-stellar/issues/132) | A two-party trading app held off on Trustless Work: an escrow that is never released can only be refunded through the dispute resolver. It asks for an on-chain deadline. | Open, since 17 Oct 2026 |
| [trustlesswork-smart-contract-stellar#109](https://github.com/Trustless-Work/trustlesswork-smart-contract-stellar/issues/109) and [#119](https://github.com/Trustless-Work/trustlesswork-smart-contract-stellar/issues/119) | Trustless Work's v2 contract now stops the resolver from also being the platform or a payee, calling that overlap a conflict of interest. The 110 mainnet escrows above predate this rule. | Closed (fixed in v2) |

Laudo is that flow as a contract: sealed offers first, then a panel both sides agreed to, then a default split that
anyone can trigger once the deadline passes.

**First integration by another team (testnet test).** [BountyBox](https://github.com/theguynextd0r/bountybox), a bug-bounty escrow also built for Build Your Bridge, tested Laudo on
one bounty, separate from its main flow. It runs on Trustless Work **v1**, so it used the
[v1-ready Laudo](https://github.com/phoenix-2203/laudo/tree/laudo-v1/integrations/trustless-work-v1) (see
[Trust model and limits](#trust-model-and-limits)). Trustless Work's API accepted Laudo as the resolver of test bounty
[BB-004](https://stellar.expert/explorer/testnet/contract/CAX56GF3QQZCBEKUC5BB3Q54DDIMXZSBIHQRBR2CGP77IUYMZGOTN2UC). BountyBox's wallets
[signed the terms](https://stellar.expert/explorer/testnet/tx/693335a9960892b3ffff7f11f0de414e603c8c2e5a14f65d5d08e9b0af4d9f09) before funding and
[opened the case](https://stellar.expert/explorer/testnet/tx/dbee1fa0b5b5bee0e5076769ed06485dc44f704c69f9a96fb91fc0ac07fa5806). Offers of 60% and 40%
overlapped, and the [last reveal paid 50/50](https://stellar.expert/explorer/testnet/tx/ca261ea82c32314e34e264461bb5989123d431915a38cd2e1dfecd7afa68a36b):
4.935 USDC to each side after BountyBox's 1% and Trustless Work's 0.3%, with no resolver key, about six minutes after
the case opened.

## How it works

```
 Dispute raised on Trustless Work
            │
            ▼
   Laudo opens a case ──► both sides seal an offer (sha256 of share + salt)
            │                       │
            │             overlap? ─┴─► yes: Laudo pays the midpoint. Settled.
            │                       └─► no: nothing leaks; another round, or…
            ▼
   Evidence window: each side files links and their SHA-256
            ▼
   Voting window: panel members vote for a split
            │
            ├─► a quorum agrees ──────► anyone calls execute ──► paid as voted
            └─► no quorum by deadline ► anyone calls execute ──► the default split is paid
```

| Piece | What it does |
|---|---|
| **Terms** (`register`) | Before money moves, the escrow's admin and every party sign the panel, the quorum (a majority), the evidence and voting windows (1 minute to 90 days) and the default split. Laudo refuses unless it is the escrow's only resolver. Terms never change. |
| **Sealed offers** (`seal_offer`, `reveal_offer`) | Each side commits to a hidden share. If the client's offer covers the freelancer's ask, the case settles at the midpoint with no panel. If not, neither side learns the other's number. |
| **Evidence** (`file_evidence`) | Up to 5 links per party, each with its SHA-256, so nobody can swap a file later. |
| **Votes** (`vote`) | Each panel member votes once, inside the window, for a split among the escrow's own parties. |
| **Payout** (`execute`) | Anyone can call it. Laudo calls the escrow's own `resolve_dispute`, so the escrow sees its resolver acting, with no key involved. |
| **Held funds** (`claim`) | If a receiver can't accept the token (no trustline, or a deleted account), Laudo holds that share until they claim it. Nobody else is blocked. |

One Laudo deployment serves any number of escrows, each with its own terms. The contract is
[`contracts/laudo/src/lib.rs`](contracts/laudo/src/lib.rs).

## A real case, step by step

Played on 13 December 2026 on the live site, by a freelancer who signed in with a passkey (a Passkey Kit smart wallet,
[`CDR3UNER…`](https://stellar.expert/explorer/testnet/contract/CDR3UNERX4SH6ZYTTXOLWJDR5BJELHNZMJS5T37LE4R5JGZ7ME6TUDCO)).
A bot plays the client and three bots sit on the panel. Every step is a real transaction
([run record](docs/runs/try-live-panel-2026-12-13.json)).

1. **A Trustless Work escrow is deployed** ([`87130aec…`](https://stellar.expert/explorer/testnet/tx/87130aec9a9345606aed33a8c566f597ba208dbc3a43d5c1a55f306ebaf6c9df))
   and **initialised with Laudo as its only dispute resolver** ([`59f1a526…`](https://stellar.expert/explorer/testnet/tx/59f1a52671382c9c4b353f3c609d1dff943fd51e15faad588d6ef270e2a75a7b)).
2. **The client and the freelancer's passkey sign the terms:** a panel of 3, quorum 2, 60-second windows, 50/50 if
   nobody acts ([`31e7e0da…`](https://stellar.expert/explorer/testnet/tx/31e7e0da3cab7229332147f0913bc6d1da027b5d8e7a725a4bde4bb3b82e3353)).
3. **The client funds 100 XLM** ([`8a5960ac…`](https://stellar.expert/explorer/testnet/tx/8a5960ac863271f44a1c17acc03fb5225bae992f5717044ece0698d5984672da))
   and then **disputes on Trustless Work** ([`a82d4953…`](https://stellar.expert/explorer/testnet/tx/a82d49536fd00fd4e856c55dca80e71fe9778970005fbe29872b4e4cefaf6f27)).
4. **Laudo opens the case** ([`6d33415d…`](https://stellar.expert/explorer/testnet/tx/6d33415de037b7e538bf571967f31433652c922227d90bf13c5cc208456e71a8)).
5. **Both sides seal offers:** the client ([`6c480565…`](https://stellar.expert/explorer/testnet/tx/6c4805653345105ea82b296fc2394df547ab64d9a42a615bca900ea32ca8813b)),
   the freelancer asking 90% ([`1178199b…`](https://stellar.expert/explorer/testnet/tx/1178199b735ca074d790eaff3172291d2ff7defa216a24e08a775df9c09bd905)).
6. **Both reveal; they don't overlap**, so nothing is paid and neither number decides anything
   ([`2c6b469f…`](https://stellar.expert/explorer/testnet/tx/2c6b469f068bbe98b5458d5c12a1843b9db7af102a4510b4a57a5d0124cf4dc6),
   [`5f2d6d1c…`](https://stellar.expert/explorer/testnet/tx/5f2d6d1c78c516400d3b611c294d4ceebaed713dce12cb5fcfbd9235bf142ea1)).
7. **Each side files evidence** with its SHA-256 ([`63f439f9…`](https://stellar.expert/explorer/testnet/tx/63f439f9b427b25d9e11863aa87096260cc402a53a79d021c72be1bbc169540e),
   [`722edd2e…`](https://stellar.expert/explorer/testnet/tx/722edd2e2acc1fc907262d8cc41fb38466321edc0f90a1b745954369d2e4d2e9)).
8. **Two of three panel members vote 70% to the freelancer** after the evidence window closes
   ([`907e92c6…`](https://stellar.expert/explorer/testnet/tx/907e92c66998eb9d1225b8044b72798e7858ef966b69db1b7928da4ec96ba596),
   [`848f9af1…`](https://stellar.expert/explorer/testnet/tx/848f9af139411a522f582a2b2a65fb7e9dc16ef8a57a2fdeb5c795ed8a4616da)).
9. **Anyone executes, and Laudo pays 70/30 through the escrow's own `resolve_dispute`**
   ([`ac860639…`](https://stellar.expert/explorer/testnet/tx/ac860639b0085d5c79ca4a88e26debfa078a7e1361367dcd6d557b27cd033ee8)).
   The award is then readable from the chain at
   [`#/award/testnet/CBBEMZZZ…`](https://uselaudo.vercel.app/#/award/testnet/CBBEMZZZF4SHRRMHKUUGZBFFKQEMEHKV7K7OAEECPPHHO7BFS4X4Q3SL).

The other two endings ran the same way the same night: **settled by sealed offers**, the whole run in 74 seconds
([record](docs/runs/try-live-settle-2026-12-13.json), reveal [`e04ee488…`](https://stellar.expert/explorer/testnet/tx/e04ee4880d6e7514993ff57d29df22632af98cbb1d0cb9472e79ee7c1f9df52a)),
and **the default split paid when nobody acted** ([record](docs/runs/try-live-silence-2026-12-13.json), execute
[`fec0a7c1…`](https://stellar.expert/explorer/testnet/tx/fec0a7c1a777202cc1d455d6a7e8dddb257d0fe51d48afa74e2c20e358e09ae3)).

## What makes Laudo different

- **Settle first, judge second.** Sealed offers give both sides a private way to meet in the middle before anyone else
  is involved. It's the double-blind method insurers have used on over
  [200,000 disputes](https://www.cbinsights.com/investor/cybersettlecom), here enforced by a contract.
- **No key can move the money.** Laudo is a contract with no admin and no upgrade function. A decision needs a quorum
  of a panel every party signed for, and the payout goes through the escrow's own code.
- **Every case ends.** Settled, decided or the default split: after the voting deadline anyone can call `execute`, and
  a keeper does it every minute, so funds never sit frozen waiting for someone.
- **It plugs into Trustless Work as it is.** All four v2 escrow builds (single- and multi-release, mainnet and the
  Trustless Work API's develop build) are handled, and tested against their real code. Platforms change one field on the
  escrow, and both sides sign the terms once, before funding.
  Support for **v1**, the build the Trustless Work API and Escrow Blocks deploy today, is on the
  [`laudo-v1` branch](https://github.com/phoenix-2203/laudo/tree/laudo-v1) and live as a [separate deployment](https://stellar.expert/explorer/testnet/contract/CDKT5CMTMHFGSU6XL7C3XFGVBE4BI3ZFARZ6NBH2WR62NEFRQBZWFB64), with offers and panel cases
  [run on real v1 escrows](https://github.com/phoenix-2203/laudo/blob/laudo-v1/docs/runs/laudo-v1-testnet-2026-12-18.json). New Trustless Work versions are added the same way, as new deployments, so running
  cases never change.
- **No seed phrase needed.** Parties and panel members can sign with a passkey, through a Passkey Kit smart wallet.

## How it compares

| | Laudo | One resolver key | Platform arbitration |
|---|---|---|---|
| Who decides | The two sides, or a panel both signed for | Whoever holds the key | An outside arbitrator |
| Cost to be heard | Network fees: about 30 US cents for a whole case on testnet | Free | An outside arbitrator's fee, split by the two sides ([Upwork](https://support.upwork.com/hc/en-us/articles/14044146250259)) |
| If nobody acts | The default split after the deadline | Funds stay locked | The escrow goes back to the client |
| If a key leaks | No key to leak: it is a contract | Every escrow it resolves is at risk | Not applicable |
| A private settlement first | Yes, sealed offers | No | Mediation, then arbitration |
| Works with Trustless Work escrows as they are | Yes, all four v2 builds | Yes | No |

## Use cases

| Use | Who | Status |
|---|---|---|
| **Disputes between clients and freelancers** settle themselves or go to a panel the platform names | Freelance marketplaces built on Trustless Work | **Live** on testnet: [Try it live](https://uselaudo.vercel.app/#/try) |
| **Milestone disputes on a grant or hackathon prize:** a panel of reviewers decides one milestone; the others keep flowing | Grant, bounty and hackathon platforms | **Live** on testnet: multi-release, [run record](docs/runs/laudo2-testnet-2026-12-12.json) |
| **Check who can move the money** in any Trustless Work escrow, testnet or mainnet | Anyone about to fund an escrow | **Live:** [Check an escrow](https://uselaudo.vercel.app/#/check) |
| **Contributor budgets with a panel of stewards**, without a multisig to coordinate | DAOs and working groups | Plan |
| **A panel a platform reuses:** saved once, shared as a link or a file or on a public list, checked against an escrow before the terms are signed | Platforms and DAOs | **Live**, first step: [Builders](https://uselaudo.vercel.app/#/builders) |
| **A keeper** that closes ready cases on its own | Everyone above | **Live** on testnet: [`keeper.yml`](.github/workflows/keeper.yml) |
| **The award in the parties' language:** English, Spanish, Turkish or Portuguese, as a link | Parties and platforms in LatAm and Türkiye | **Live:** [an award in Turkish](https://uselaudo.vercel.app/#/award/testnet/CBBEMZZZF4SHRRMHKUUGZBFFKQEMEHKV7K7OAEECPPHHO7BFS4X4Q3SL?lang=tr) |
| **Mainnet deployment** | Everyone above | Plan |

## When money moves

| Moment | What moves | Laudo records |
|---|---|---|
| Terms are registered | Nothing | Panel, quorum, windows, default split, parties |
| The client funds the escrow | Client → escrow (Trustless Work) | Nothing |
| A party disputes | Nothing; the escrow locks | Nothing until a case is opened |
| Offers overlap | Escrow → the two sides at the midpoint, through the escrow's `resolve_dispute` | Outcome: settled, amounts paid |
| A quorum votes, or the deadline passes | Escrow → parties as voted, or as the default split says | Outcome: panel decision or default, amounts paid |
| A receiver can't accept the token | Their share goes to Laudo instead, and waits | Held amount; `claim` pays it out once they can receive |

Trustless Work's protocol fee and the platform fee come out of the escrow as usual. Laudo takes no fee.

## How it uses Stellar tools

| Tool | What it does in Laudo | Where |
|---|---|---|
| **Trustless Work** (ecosystem tool) | Laudo is the dispute resolver of Trustless Work escrows. It reads each escrow's roles and balance, refuses unless it is the only resolver, and pays through `resolve_dispute` in the argument shape of each of the four v2 builds. The tests run against Trustless Work's real escrow code, pinned by hash. Try it live deploys a real Trustless Work escrow (the Trustless Work API's testnet build) for every visitor. | [`contracts/laudo/src/lib.rs`](contracts/laudo/src/lib.rs) (`EscrowKind`, `view_escrow`, `pay`), [`vendor/trustless-work/`](vendor/trustless-work/) (`SHA256SUMS`, `SOURCE.md`), [`apps/web/src/lib/demo.ts`](apps/web/src/lib/demo.ts) |
| **Passkey Kit / Smart Wallets** (ecosystem tool) | Sign in with a fingerprint, face or device PIN: Passkey Kit creates a smart wallet controlled by that passkey, and it signs the terms, offers, evidence and votes. Laudo treats the wallet like any other address. Laudo's relayer pays the network fee; it only pays for calls into Laudo or a Passkey Kit wallet deploy, and can't sign for anyone. | [`apps/web/src/lib/passkey.ts`](apps/web/src/lib/passkey.ts), [`deploy/server/rules.mjs`](deploy/server/rules.mjs), [`apps/web/src/lib/submit.ts`](apps/web/src/lib/submit.ts), [`scripts/e2e/try-live.py`](scripts/e2e/try-live.py) |
| **Reflector** (ecosystem tool) | The case page shows what an escrow is worth today in a local currency (USD, EUR, BRL, MXN, ARS and more on mainnet, such as CLP and TRY). It reads Reflector's crypto feed for the token's USD price and its fiat feed for the exchange rate, on the same network as the escrow, and shows when Reflector last updated. Read-only: payouts never depend on a price. | [`apps/web/src/lib/reflector.ts`](apps/web/src/lib/reflector.ts), [`apps/web/src/components/LocalValue.tsx`](apps/web/src/components/LocalValue.tsx), checked in [`judge-check.mjs`](scripts/testnet/judge-check.mjs) |
| **Soroban** | The contract itself: authorisation by `require_auth`, contract-to-contract calls into the escrow, ledger time for the windows, and SHA-256 for sealed offers and evidence. | [`contracts/laudo/`](contracts/laudo/) (soroban-sdk 29.0.1) |
| **Stellar RPC** | The site reads escrows and cases straight from the chain on testnet and mainnet, with no backend. | [`apps/web/src/lib/chain.ts`](apps/web/src/lib/chain.ts) |

## Live on testnet

| What | Address | |
|---|---|---|
| Laudo contract | [`CASDIJ7I7EWWUJMDA32PHAHDWBYCIUL5DVKWCKTY2LCK2IUUDFLE2R65`](https://stellar.expert/explorer/testnet/contract/CASDIJ7I7EWWUJMDA32PHAHDWBYCIUL5DVKWCKTY2LCK2IUUDFLE2R65) | wasm sha256 `8f3b02f4…4a04b85`, the same as `stellar contract build` from this repo |
| Website | https://uselaudo.vercel.app/ (and https://phoenix-2203.github.io/laudo/) | Try it live, check an escrow, case pages, awards, [history](https://uselaudo.vercel.app/#/history), proof, builders |
| Laudo's server | [`https://uselaudo.vercel.app/api/health`](https://uselaudo.vercel.app/api/health) | On a VPS, behind Vercel: the fee relayer for passkey wallets, the public panel list, the keeper every minute ([`deploy/`](deploy/)) |
| Single-release (mainnet build) case, panel decided | [`CBX7RH4Q…`](https://stellar.expert/explorer/testnet/contract/CBX7RH4QRXQUWSBILSQDBI76KRWBFNL6WND52PUH5GY3J4L2TG4ZOWJZ) | [run record](docs/runs/laudo2-testnet-2026-12-12.json) |
| Single-release (Trustless Work API build) case, settled | [`CDIQOISY…`](https://stellar.expert/explorer/testnet/contract/CDIQOISYZQJUHNWDJJ6QTEJAALXIQ7M762ZLKPU5CBUXC7FXAZE5TGE7) | same |
| Multi-release (mainnet build) case, default applied to milestone 1 only | [`CCOIPQE2…`](https://stellar.expert/explorer/testnet/contract/CCOIPQE2THDVCCKM4CL67QEH3ZR7HDBLNIJ3KRDR3NOXOEE4JPNPGRDQ) | same |
| Multi-release (develop build) case, receiver's account deleted, share held and claimed | [`CA4Q7W6Z…`](https://stellar.expert/explorer/testnet/contract/CA4Q7W6ZYS4GVBIMHRWNLPPN4P6WHOXZTFEZRT6PKKIDP2OT47GJOFQJ) | same |

The [Proof page](https://uselaudo.vercel.app/#/proof) lists every transaction of these runs, and the attacks the
contract refused on chain.

## Hackathon requirements

| Requirement | Where to see it |
|---|---|
| A working demo | [Try it live](https://uselaudo.vercel.app/#/try): three endings, run on 13 Dec ([records](docs/runs/)) |
| A README that says what it does, how to run it and which Stellar tools it uses | This file: [Run it](#run-it), [How it uses Stellar tools](#how-it-uses-stellar-tools) |
| A real problem for real users | [The problem](#the-problem), measured on mainnet ([scan](scripts/scan/README.md)) |
| Bonus: two or more ecosystem tools | ✅ Trustless Work, ✅ Passkey Kit / Smart Wallets and ✅ Reflector, with file paths [above](#how-it-uses-stellar-tools) |
| Public repo, built during the event | This repo; the first commit is 11 Dec 2026, inside the 8–20 Dec building period |
| Track | Open / Builder Tools: a contract other builders plug into, with a [builder page](https://uselaudo.vercel.app/#/builders) and generated TypeScript bindings ([`packages/laudo-client`](packages/laudo-client)) |

## Screens

| | |
|---|---|
| ![Try it live: creating a passkey wallet named "Ana (freelancer)" before the escrow is set up](docs/screens/try-passkey.png) | ![Try it live after a case: the panel decided, 30 XLM to the client and 70 XLM to the freelancer, with all seven setup transactions linked](docs/screens/try-panel-decided.png) |
| **Try it live:** sign in with a passkey, no extension | **The panel decided:** every setup step links to its transaction |
| ![A case page: Laudo is the only resolver, a timeline of the case, evidence with hashes and two panel votes](docs/screens/case.png) | ![The printable award, "Laudo arbitral", with the parties, the split, the panel and the windows](docs/screens/award.png) |
| **Case page** for any escrow, testnet or mainnet | **The award**, read from the chain, printable |
| ![The builders page: a saved panel called "Design disputes" with three addresses, the terms sliders, and the registration code filled in with those addresses](docs/screens/builders.png) | ![The home page in Spanish](docs/screens/home-es.png) |
| **Builders:** one field plus signed terms; save, share and check a panel | **English and Spanish** throughout |
| ![The same award in Turkish: "Hakem kararı", with the parties, the split and the windows in Turkish](docs/screens/award-tr.png) | ![The case page's roles list, with "Worth today ≈ R$69.78" and a currency picker, from a Reflector price](docs/screens/case-value.png) |
| **The award in four languages:** EN, ES, TR, PT | **Worth today**, in a local currency, from Reflector |

## What has been verified

| Check | Where | Result |
|---|---|---|
| Contract tests against Trustless Work's real escrow code, all four builds | `cargo test`, [`test.rs`](contracts/laudo/src/test.rs), CI on every push | 24 passing |
| Today's risk, reproduced | test `a01` | one of three resolvers alone moves the whole balance to an outside address |
| Terms: sole resolver, everyone signs, fixed, valid | tests `b01`–`b06` | refusals as expected |
| Panel decisions, quorum, windows, outsiders, double votes, double execute, impostors | tests `c01`–`c09` | paid only by a quorum, inside the windows; everything else refused |
| Sealed offers: overlap settles at the midpoint, no overlap leaks nothing, seals are binding | tests `d01`–`d03` | as designed, on every build |
| Flooding, fee routing, receivers who can't accept, exact payouts over 60 random splits | tests `e01`–`f02` | refused or paid exactly |
| One Laudo serving escrows of different builds | test `g01` | settled independently |
| Every build on testnet, with the attacks refused live | [`scripts/testnet/laudo2.mjs`](scripts/testnet/laudo2.mjs), [record](docs/runs/laudo2-testnet-2026-12-12.json) | 4 builds, 3 outcomes, refusals recorded |
| The live site, all three endings, with a passkey | [`scripts/e2e/try-live.py`](scripts/e2e/try-live.py), [records](docs/runs/) | 3 of 3 |
| The relayer pays for a passkey wallet, then a full case on the Vercel site | [record](docs/runs/try-live-panel-2026-12-14.json), [`rules.test.mjs`](deploy/server/rules.test.mjs) in CI | panel decided; calls to other contracts refused |
| The live site with Varial (Freighter), signed by hand in the extension | [record](docs/runs/try-varial-silence-2026-12-14.json) | default split paid |
| A case left open on the live site, closed by the keeper after the voting window | [`keeper.mjs`](scripts/testnet/keeper.mjs), [record](docs/runs/try-live-walk-away-2026-12-14.json) | closed, default split paid; the first run also closed 14 other abandoned cases |
| Deployed code, vendored code, Reflector feeds, every recorded case and transaction | [`scripts/testnet/judge-check.mjs`](scripts/testnet/judge-check.mjs) | 40 of 40 with a local build (39 of 39 without) |
| Web unit tests (including saved panels), typecheck, build | `npm test`, `npm run build` in `apps/web`, CI | 13 passing |

## Trust model and limits

- **Laudo holds no funds and has no admin.** There is no upgrade function. The only funds it ever holds are a share
  owed to a receiver who can't accept the token yet, and only that receiver can claim it.
- **A panel member can't act alone,** vote twice, vote outside the window, or pay anyone outside the escrow's parties.
  Panel members can't be a party, the platform, the admin or Laudo itself.
- **Who picks the panel?** Whoever sets up the escrow proposes it, usually the platform; the terms take effect only when
  the admin and every party sign. Laudo makes the rules binding. It doesn't make a panel neutral or pay it.
- **Offers stay private only until revealed.** A sealed offer is a hash; the share appears on chain when its owner
  reveals it. The website keeps each offer's salt in that browser, and offers a backup file to reveal it from another device.
- **Evidence is a link and its hash.** The file itself lives wherever the link points.

Known limits, honestly:

- **Testnet only.** The mainnet contract isn't deployed yet; the escrow checker already reads mainnet.
- **The relayer runs on testnet,** funded by Friendbot. On mainnet it needs real XLM; if it's down, the site falls back to a
  throwaway testnet account in the browser.
- **Laudo's server is one VPS** (relayer, panel list, fast keeper). Laudo itself doesn't depend on it: the contract, the
  site and the GitHub keeper keep working without it.
- **Panel members are not paid** by Laudo, and nothing ranks or vets them.
- **The case index lives in this repo** (the `data` branch), written by the keeper; each entry can be checked on chain.
- **The keeper runs every minute on the VPS,** with a GitHub job as a backup. GitHub asks for every 10 minutes but often
  runs scheduled jobs hours apart, so the VPS does the real work. Anyone can still call `execute`.
- **Published panels are a plain list,** with a limit of 5 an hour per address. Nothing ranks or vets a panel yet.
- **Worth today is a guide, not a quote.** It uses Reflector's latest price; testnet feeds cover fewer currencies than mainnet.
- **A Try it live run is kept in the browser** it started in, across tabs and reloads, not on another device.
- Laudo handles escrows with up to 8 parties and panels of up to 9.
- **If a platform changes the escrow's receiver after the terms are signed,** the panel and the default split still pay
  only the people who signed, but this deployment lets the new receiver make sealed offers. The `laudo-v1` branch limits
  offers to signers too (test B08); it ships with the next deployment.
- **Anyone can deploy a contract that imitates an escrow** and run a Laudo case on it. It can only move its own money,
  and the case page and the award say plainly when an escrow doesn't run a Trustless Work build Laudo knows.
- **Register the terms before funding.** If an escrow names Laudo as its only resolver but nobody registered terms, a
  dispute can't open a case until every party signs terms, and a side that is losing may refuse. The case page warns
  about an escrow in this state, and `laudo.ts` and the Builders page register terms first.
- **A round of offers that doesn't meet shows both numbers.** Each side can offer again in a new round.
- **Terms and cases stay on chain for 180 days after they were last used,** then go to Stellar's archive. Anyone can
  restore them for a small fee; nothing is lost.

## Architecture

```
Browser (React, no backend)                              Stellar (Soroban)
  Try it live, case pages, awards ── Stellar RPC ──►  Laudo contract ── invoke ──► Trustless Work escrow
  passkey wallet (Passkey Kit)  ── signed auth ──►      (terms, cases,            (resolve_dispute pays
  or Varial, or a test key                               offers, votes)             the parties)
```

```
contracts/laudo/            The Soroban contract and its 24 tests
vendor/trustless-work/      Trustless Work v2 escrow wasm, four builds, pinned by sha256 (test fixtures)
packages/laudo-client/      Generated TypeScript bindings for Laudo
packages/tw-escrow-client/  Generated TypeScript bindings for the Trustless Work escrow
apps/web/                   The website: Try it live, checker, case pages, awards, proof, builders
scripts/testnet/            laudo2.mjs (all builds on testnet), judge-check.mjs and keeper.mjs
deploy/                     Laudo's optional server: relayer, panel list, keeper every minute, one-command installer
.github/workflows/          ci.yml, pages.yml (the site) and keeper.yml (backup keeper)
scripts/e2e/                try-live.py: the live site, with a passkey
scripts/scan/               The mainnet scan behind the problem's numbers
scripts/brand/              Generators for docs/brand
docs/                       Run records, brand kit, screenshots
```

## Run it

Toolchain: Rust stable with `wasm32v1-none`, Stellar CLI 30.0.1, Node 22, Python 3 with Playwright.

```bash
# The contract: 24 tests against Trustless Work's real escrow code
cargo test -- --test-threads=1
stellar contract build            # target/wasm32v1-none/release/laudo.wasm

# Check every on-chain claim in this README (read-only)
cd scripts/testnet && npm ci && node judge-check.mjs

# Close every ready case on testnet (what the scheduled keeper runs); --dry only lists them
node keeper.mjs --dry

# Run all four Trustless Work builds on testnet (uses testnet XLM and stellar CLI identities)
node laudo2.mjs                   # or LAUDO_ID=C... node laudo2.mjs
```

```bash
# The website
cd packages/laudo-client && npm ci && cd ../tw-escrow-client && npm ci && cd ../../apps/web
npm ci
npm run dev                       # points at the testnet Laudo above
npm test                          # unit tests
LIVE=1 npx vitest run src/lib/demo.live.test.ts   # all three endings on testnet, from Node

# The live site end to end, with a passkey (pip install playwright && playwright install chromium)
python3 scripts/e2e/try-live.py --ending panel    # or settle, silence, or walk-away (left for the keeper)
```

```bash
# Laudo's optional server, on a fresh Ubuntu or Debian VPS (relayer, panel list, keeper every minute)
curl -fsSL https://raw.githubusercontent.com/phoenix-2203/laudo/main/deploy/install.sh | sudo bash
cd deploy/server && npm ci && npm test   # its relay and panel rules, locally
```

## Roadmap

Done during the event, from the first roadmap: the keeper, a fee relayer for passkey wallets (on testnet), saved
panels and a public list of them, the award in Turkish and Portuguese, and what an escrow is worth in a local currency.

All of this is plan, not built yet:

- **Next:** deploy Laudo to mainnet; fund the relayer and the keeper there; run a first real case with a platform
  built on Trustless Work.
- **Then:** an independent security review before larger amounts; each panelist's track record, read from the chain,
  beside the public panel list; an optional panel fee set in the terms.
- **Later:** appeals to a larger panel, with its own window and quorum; offers made and shown in a local currency;
  more languages for the award.

## Team

**PH0ENIX TEAM**

| Member | GitHub | Role |
|---|---|---|
| ph0enix | [@phoenix-2203](https://github.com/phoenix-2203) | Everything: contract, web app, design |

## Licence

[MIT](LICENSE)
