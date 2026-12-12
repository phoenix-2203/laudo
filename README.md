# Laudo

**No single key decides your dispute.**

*Laudo* is Spanish and Portuguese for an arbitration award: the binding decision of a panel.

Laudo is a Soroban contract you name as the Dispute Resolver of a
[Trustless Work](https://www.trustlesswork.com) v2 escrow. Disputes are then
settled by a panel with a quorum, inside fixed evidence and voting windows,
with a default outcome if the panel goes silent. No private key can resolve an
Laudo escrow, and Trustless Work needs no change.

Built for the Build Your Bridge hackathon (Stellar Chile, Stellar Türkiye, Rise In), Open / Builder Tools track.

## The problem

In Trustless Work's v2 escrow contract
([`single-release-main-v2`](https://github.com/Trustless-Work/Trustless-Work-Smart-Escrow/tree/single-release-main-v2), commit `724241d`, Nov 24 2026):

| What the code does | Where | Consequence |
| --- | --- | --- |
| `resolve_dispute` checks `roles.dispute_resolvers.contains(resolver)`, then `resolver.require_auth()` | `core/dispute.rs`, `core/validators/dispute.rs` | Any **one** listed resolver can send all disputed funds anywhere, alone. v2 allows up to five resolvers, so each extra resolver is one more key that can do this |
| No time logic anywhere in the escrow | `contracts/escrow/src` | No evidence window, no deadline, no default outcome. If the resolver never acts, disputed funds stay locked |
| `withdraw_remaining_funds` is resolver-only too | `core/dispute.rs` | Same single key over leftovers |

Trustless Work's own audit (Nov 2025) says the dispute resolver "has complete
control over how the funds in the Smart Escrow will be" split. A community issue,
[#132](https://github.com/Trustless-Work/trustlesswork-smart-contract-stellar/issues/132)
(Oct 2026, still open), asks for an on-chain deadline because a v2 escrow has no time field.

Test `a01` below reproduces it against Trustless Work's real wasm: one of three
resolvers signs alone and moves 997 of 1,000 USDC to an outside address.

## How Laudo works

1. **Register terms before funding.** The escrow's admin registers a panel,
   a quorum (strict majority), an evidence window, a voting window and a default
   split. Laudo refuses unless it is the escrow's *only* resolver. Terms never
   change, so funders see them first. If an escrow was funded before its terms
   were set, terms need the signature of the admin and every party.
2. **Open a case** once a party disputes the escrow on Trustless Work. Anyone can call.
3. **File evidence**: each party posts a URI and its SHA-256 during the evidence window.
4. **Vote**: panel members each vote once for a split during the voting window.
5. **Execute**: anyone can call. If a quorum voted for the same split, it is
   paid; if voting closed without one, the default split is paid. Laudo calls the
   escrow's `resolve_dispute` itself, so the escrow's `require_auth()` on
   Laudo's address passes by contract invocation, with no signature.

One Laudo deployment serves any number of escrows, each with its own terms.

## Run the tests

Tests run Laudo against Trustless Work's v2 escrow compiled from unmodified
source (`vendor/trustless-work/`, see `SOURCE.md` for commit and sha256).

```bash
cargo test -- --nocapture --test-threads=1
```

| Test | Result |
| --- | --- |
| a01 Today: one of three resolvers signs alone | moves 997 of 1,000 USDC to an outside address |
| b01 Laudo plus another resolver | refused: `NotSoleResolver` |
| b02 Terms after funding | refused unless the admin and every party sign |
| b03 Terms without the escrow admin's signature | refused |
| b04 Party on panel, quorum 1 of 3, 10 s window, bad default split | all refused |
| b05 Changing terms | refused: `TermsAlreadyRegistered` |
| b06 Case with no dispute on the escrow | refused: `EscrowNotDisputed` |
| c01 2-of-3 verdict, all signatures switched off | executed: freelancer 697, client 299 USDC |
| c02 Outside call naming Laudo as resolver | refused |
| c03 One vote | refused: `QuorumNotReached` |
| c04 Two different verdicts | refused: `QuorumNotReached` |
| c05 Panel silent past deadline | default applied, client refunded 997 USDC |
| c06 Early vote, late evidence, late vote | all refused |
| c07 Outsider vote, payout to a panel member, split not 100%, double vote, outsider evidence | all refused |
| c08 Execute twice | refused: `AlreadyExecuted` |
| c09 Evidence or vote without the signer's own signature | refused |
| c10 Second escrow on the same Laudo | settled independently |

The 3 USDC difference in payouts is Trustless Work's 0.3% protocol fee.

## Run it on testnet

The full flow has run on testnet: see [docs/testnet-run.md](docs/testnet-run.md) for every
transaction, including one resolver draining an ordinary escrow alone.

Needs the [Stellar CLI](https://developers.stellar.org/docs/tools/cli) (v25.2+) and `jq`.

```bash
./scripts/testnet-e2e.sh            # Laudo end to end
ATTACK=1 ./scripts/testnet-e2e.sh   # also reproduce today's single-resolver risk
TW_API_KEY=id.secret ./scripts/testnet-e2e.sh   # create the escrow through Trustless Work's API
```

The script creates identities, asks you once for testnet USDC from
[faucet.circle.com](https://faucet.circle.com), deploys Laudo, creates an
escrow with Laudo as its only resolver, then runs the full case with 60-second
windows. Execute is sent by a bystander account with no role.

## Web app

`apps/web` is the case file for an escrow: paste an escrow contract id and it tells you
who can settle it on their own, shows the Laudo terms, and walks parties and panel members
through evidence, votes and settlement.

Panel members can sign in with a **passkey** (fingerprint, face or device PIN) instead of a
wallet. [Passkey Kit](https://github.com/stellar/passkey-kit) creates a Stellar smart wallet
controlled only by that passkey and signs each Laudo authorization with it; Laudo's contract
treats the wallet like any other address. On testnet a throwaway friendbot-funded account in the
browser pays fees, because Passkey Kit's hosted relayer only sponsors calls into the wallet
itself. On mainnet that job belongs to a fee-sponsoring relayer (OpenZeppelin Relayer Channels
behind a proxy that allows Laudo's functions). Anyone with Varial (formerly Freighter) can use it
instead. `scripts/passkey-e2e.py` tests the passkey path end to end.

```sh
cd packages/laudo-client && npm ci && cd ../tw-escrow-client && npm ci && cd ../../apps/web
npm ci
VITE_LAUDO_ID=C... npm run dev   # the Laudo contract printed by scripts/testnet-e2e.sh
npm test                         # quorum rule, case phases, risk check, formatting
```

Without `VITE_LAUDO_ID` the app still runs: the checker, the sample case
(`#/case/sample`), the terms builder and the attack lab work with sample data.

The `pages` workflow publishes it to GitHub Pages on every push to the web app, pointed at
the testnet Laudo in [docs/testnet-run.md](docs/testnet-run.md). Pages must be switched on once:
Settings > Pages > Source: GitHub Actions. Set the repo variable `LAUDO_ID` to point at another
deployment.

## Security model

- Laudo holds no funds and has no admin key or upgrade path.
- A panel member cannot vote a payout to anyone outside the escrow's parties, cannot vote twice, and cannot act alone.
- Quorum is a strict majority, so two different verdicts can never both pass.
- Terms are fixed before any money enters the escrow, or, if money is already in, only with every party's signature.
- **Who picks the panel?** The escrow's admin, at creation. Funders see the panel before they fund. Laudo makes the rules binding; it does not make the panel neutral.

Not yet covered: multi-release escrows (per-milestone disputes), `withdraw_remaining_funds`, panel fees.

## Layout

```
contracts/laudo/        Soroban contract and tests
vendor/trustless-work/ Trustless Work v2 escrow wasm (test fixture, unmodified source)
scripts/               testnet end-to-end script
packages/laudo-client/ TypeScript bindings for the Laudo contract (generated)
packages/tw-escrow-client/ TypeScript bindings for the Trustless Work escrow (generated)
apps/web/              Vite + React case file, terms builder and attack lab
```

## License

MIT
