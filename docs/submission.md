# Submission text

Short versions of the README for the Stellar Passport form. Cut to the field you have.

## Name

Laudo

## One line (under 100 characters)

A dispute layer for any Trustless Work escrow: settle it between you, or let a panel decide.

## Short description (under 256 characters)

Laudo replaces the single key that decides every Trustless Work escrow dispute. Both sides seal offers first; if they
don't meet, a panel both signed for votes; if nobody acts, an agreed split is paid. Live on testnet, with passkeys.

## Description

Today every dispute on a Trustless Work escrow is decided by one address, the dispute resolver, alone. On Stellar
mainnet, all 164 two-party Trustless Work escrows we found name exactly one resolver, and in 110 of them it is the same
address that gets paid.

Laudo is a Soroban contract you name as that resolver instead. Each side first seals an offer; if the offers overlap,
Laudo pays the midpoint at once. If not, each side files evidence (a link and its SHA-256) and a panel that both of them
signed for votes on a split; a quorum decides. If nobody acts by the deadline, the default split they agreed at the start
is paid. Anyone can call the payout, so funds never freeze, and Laudo pays through the escrow's own resolve_dispute, so
Trustless Work's code doesn't change.

It handles all four Trustless Work v2 escrow builds and is tested against their real code (24 contract tests). People
sign in with a passkey through Passkey Kit smart wallets: no extension, no seed phrase. Try it live runs a real case on
Stellar testnet in about three minutes, ending any of the three ways, and a read-only judge check verifies every
on-chain claim (40/40 with a local build, 39/39 without). A keeper closes every ready case on testnet every minute, and passkey users' fees are paid by Laudo's relayer. Platforms can save a panel and
share it as a link, the award reads in English, Spanish, Turkish or Portuguese, and the case page shows what an escrow
is worth today in a local currency, priced by Reflector.

## What makes it different

- Settle first: sealed offers meet in the middle before any panel is involved.
- No key can move the money: a contract with no admin; decisions need a quorum.
- Every case ends: settled, decided or the default split, callable by anyone, and a keeper does it on schedule.
- Plugs into Trustless Work as it is: all four v2 builds, a one-field change for platforms.
- Passkey sign-in, no seed phrase.

## Ecosystem tools used

Trustless Work (escrows; Laudo is their dispute resolver), Passkey Kit / Smart Wallets (passkey sign-in and signing) and
Reflector (an escrow's value in a local currency on the case page).

## Links

- Live site: https://uselaudo.vercel.app/ (also https://phoenix-2203.github.io/laudo/)
- Try it live: https://uselaudo.vercel.app/#/try
- Repo: https://github.com/phoenix-2203/laudo
- Demo video: https://youtu.be/CCyoaDT4xp0
- Pitch deck: https://github.com/phoenix-2203/laudo/blob/main/docs/Laudo-pitch-deck.pdf
- Laudo on testnet: CASDIJ7I7EWWUJMDA32PHAHDWBYCIUL5DVKWCKTY2LCK2IUUDFLE2R65

## Track

Build Your Bridge, Open / Builder Tools.

## Team

PH0ENIX TEAM: ph0enix (@phoenix-2203).
