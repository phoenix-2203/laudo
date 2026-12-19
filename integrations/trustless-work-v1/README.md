# Laudo for Trustless Work v1 apps

`laudo.ts` is a drop-in module for apps that create **Trustless Work v1 single-release** escrows
(Escrow Blocks, the Trustless Work API). It talks to the v1-ready Laudo on testnet,
`CDKT5CMTMHFGSU6XL7C3XFGVBE4BI3ZFARZ6NBH2WR62NEFRQBZWFB64`, built from this branch.

Only dependency: `@stellar/stellar-sdk` (tested with 17.5). No `Buffer` needed, so it runs in the browser as is.

**Before you rely on it:**
- Register the terms **before** the escrow is funded. If an escrow names Laudo as its only resolver and has no terms, a
  dispute can't open a case until every party signs terms, which a losing side may refuse.
- The deployed `CDKT5…` predates one fix on this branch (test B08): if a platform changes the escrow's receiver after the
  terms are signed, that deployment still lets the new receiver make sealed offers. The panel and the default split
  pay only the people who signed. The fix ships with the next deployment, so don't change roles after registering.

## Wiring it into an app

| Step | Who | Call |
|---|---|---|
| Create the escrow with Laudo as dispute resolver | platform | your existing create flow, `disputeResolver = LAUDO_ID` (a `C…` address, so a resolver field that only accepts `G…` needs to allow it) |
| Agree the terms, once, **before funding** | platform starts, company and researcher sign, platform sends | `startTerms` → `signTerms` (each party; pass the JSON between devices) → `submitTerms` |
| Fund and dispute | as today | Trustless Work |
| Open the case | anyone | `openCase` |
| Settle | company and researcher | `sealOffer` (keep the salt) → `revealOffer`; overlapping offers pay the midpoint at once |
| Evidence | company and researcher | `fileEvidence` (link ≤ 200 bytes and its SHA-256) |
| Panel | panel members, after the evidence window | `vote` with a `split({...})` in basis points |
| Pay out | anyone, after quorum or the voting deadline | `payOut` |
| Show status | anyone, no wallet | `getCase`, `hasTerms` |

Signers come from Stellar Wallets Kit: `kitSigner(StellarWalletsKit, address)`. Signing the terms uses the
wallet's `signAuthEntry`, which Freighter/Varial support; check the others before relying on them.

On v1 the escrow's `platform` stands in for the admin role, so it starts and sends the terms. If the
platform is also the company, only the researcher signs in between (`startTerms` returns who must sign).

## Tested

`npx tsx test-on-testnet.ts` creates two v1 escrows on testnet (same wasm the Trustless Work API deploys,
`7c3f7b2a…`), passes the terms between signers as JSON, and runs both endings: sealed offers that settle,
and a 2-of-3 panel verdict paid out by a bystander.
