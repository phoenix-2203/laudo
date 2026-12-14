# Laudo case index

`cases.json` lists every Laudo case on Stellar testnet: escrow, milestone, when it opened, its parties, its outcome
and who was paid what (in stroops, 1 XLM = 10,000,000). The keeper
([`scripts/testnet/keeper.mjs`](https://github.com/phoenix-2203/laudo/blob/main/scripts/testnet/keeper.mjs)) updates
it every 10 minutes from Laudo's own events and `get_case`, and commits only when a case is added or closes.

Testnet RPC keeps about a week of events; this file keeps them all. The website's History page reads it. Everything in
it can be checked on chain: open any escrow at https://phoenix-2203.github.io/laudo/#/check.
