# Laudo's server (optional)

Laudo works without a server: the contract is on chain, the website is static, and the keeper runs on GitHub Actions.
This adds conveniences on a VPS of your own, all on Stellar testnet:

| Service | What it does | Why |
|---|---|---|
| **Fee relayer** (`POST /relay`) | Pays the network fee for one call into Laudo, or a Passkey Kit wallet deploy, after the user's passkey has signed it | Passkey wallets hold no XLM; without it the browser keeps a throwaway testnet account to pay fees, which wouldn't work on mainnet |
| **Public panel list** (`/panels`) | Platforms publish a panel others can browse and reuse; the publisher keeps a delete token | Saved panels otherwise live in one browser |
| **Fast keeper** | Closes ready cases every minute, and serves the case index at `GET /cases` | GitHub's schedule runs every 10 minutes at best |

What the relayer will and won't pay for is in [`server/rules.mjs`](server/rules.mjs): only one call, only into
Laudo (or a Passkey Kit wallet deploy), only with authorizations signed by other addresses, at most 5 XLM in fees,
30 calls a minute per IP. It is only the fee payer: it can't sign for anyone or move anyone's money. Its key is
made on the server (`/var/lib/laudo/relayer.secret`, readable only by the `laudo` user) and Friendbot funds it.

## Install

On a fresh Ubuntu or Debian VPS, as root:

```bash
curl -fsSL https://raw.githubusercontent.com/phoenix-2203/laudo/main/deploy/install.sh | sudo bash
```

It prints the server's address at the end, `https://<ip-with-dashes>.sslip.io` unless you pass `LAUDO_HOST=your.domain`.
The website uses it once `VITE_API_URL` is set to that address in [`pages.yml`](../.github/workflows/pages.yml).
Ports 80 and 443 must be open. It updates itself from this repo every hour; run the script again to update now.

```bash
systemctl status laudo-api            # the server
journalctl -u laudo-keeper -n 20      # the keeper's last runs
curl -s https://<host>/health         # relayer address and balance, panels, last keeper run
```

## Run it locally

```bash
cd deploy/server && npm ci && npm test
LAUDO_DATA=/tmp/laudo node server.mjs     # http://127.0.0.1:8797
```
