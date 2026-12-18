# Vendored Trustless Work escrows (test fixtures and interface references)

Laudo never deploys these. The tests run Laudo against them, and `contractimport!`
reads their types. All are unmodified Trustless Work code; checksums are in
`SHA256SUMS` and checked in CI.

| File | What it is | Source |
|---|---|---|
| `escrow_single_release_v2.wasm` | Single-release, main branch. Mainnet single-release v2 escrows use this interface (mainnet build `414237fe…` has the same `resolve_dispute`) | Built from `single-release-main-v2` @ `724241df89903939420c0a64a21ae7cf61e44a7f` with stellar-cli 30.0.1 |
| `escrow_multi_release_v2.wasm` | Multi-release, main branch, as deployed on mainnet | Fetched from mainnet escrow `CDKWEI65IGTVRWWHLA5OMWK2EVUFOV223V7T3Q5K3KK5KFJ2PD3YEJFG` (wasm `0e4187eb…`) |
| `escrow_single_release_v2_develop.wasm` | Single-release, develop branch, as the Trustless Work API deploys it on testnet (protocol 30) | Fetched from a testnet escrow created by the API (wasm `20acea48…`) |
| `escrow_single_release_v2_develop_test.wasm` | The same develop source, compiled for the local test host (the testnet build above targets protocol 30, newer than soroban-sdk 29's test host) | Built from `single-release-develop-v2` @ `a61ca9e487967dc8254a7b2c0f9280f569521aba` |
| `escrow_single_release_v1.wasm` | Single-release **v1**, as the Trustless Work API and Escrow Blocks deploy it today (one `dispute_resolver`, no admin role) | Fetched from testnet escrow `CAPVHY62AWT5WIQHKZCWI6KODVL5DPRGURD3JC5FXT5J2RDTCLJ44UYN` (wasm `7c3f7b2a…`), a BountyBox bounty created through the API |
| `escrow_multi_release_v2_develop.wasm` | Multi-release, develop branch | Built from `multi-release-develop-v2` @ `3c52edde586f561b77221ef715ae1f7a41f3f090` |

How the builds differ for a dispute resolver:

| Build | `resolve_dispute` arguments |
|---|---|
| single, main | `(resolver, payouts)` |
| single, develop | `(resolver, trustless_work_address, payouts)` |
| single, v1 | `(resolver, trustless_work_address, payouts)` |
| multi, main | `(resolver, milestone_indices, payouts)` |
| multi, develop | `(resolver, trustless_work_address, milestone_indices, payouts)` |

Laudo stores which build an escrow runs (`Terms.kind`) and calls the matching
shape. For develop builds it passes the Trustless Work fee account fixed when
Laudo was deployed, never one chosen per call.
