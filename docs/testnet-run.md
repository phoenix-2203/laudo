# Testnet run, 11 Dec 2026

`ASSET=xlm ATTACK=1 ./scripts/testnet-e2e.sh`, run end to end on Stellar testnet.
Every step below can be checked on stellar.expert.

| | Contract |
|---|---|
| Laudo | [CDGWGJGBXSMWKO3KBWKAAFDYZNKV2B7YNR3BISIKHNMEH6R5YWXCKWR3](https://stellar.expert/explorer/testnet/contract/CDGWGJGBXSMWKO3KBWKAAFDYZNKV2B7YNR3BISIKHNMEH6R5YWXCKWR3) |
| Trustless Work v2 escrow, Laudo as its only dispute resolver | [CC6RKUPGEPGV4BXIJV7THHZIM6LAFZTWF6AGHWBI36NELEDLYZ6IB32L](https://stellar.expert/explorer/testnet/contract/CC6RKUPGEPGV4BXIJV7THHZIM6LAFZTWF6AGHWBI36NELEDLYZ6IB32L) |
| Trustless Work v2 escrow with three ordinary resolvers (the attack) | [CDVZ5264DUY5BZDUZN3WYVAD7CS44LLM7JRKQFZKLCT4Z6THAK564FAK](https://stellar.expert/explorer/testnet/contract/CDVZ5264DUY5BZDUZN3WYVAD7CS44LLM7JRKQFZKLCT4Z6THAK564FAK) |

The escrow is Trustless Work's own `single-release-main-v2` wasm, unmodified
(see `vendor/trustless-work/SOURCE.md`), deployed directly because no Trustless Work
API key was used.

## A dispute settled by a 2-of-3 panel

1. [Terms registered](https://stellar.expert/explorer/testnet/tx/594ba206173fb48584d951115fb41c7e13f13759d30fe5d728ae6d976794330d) before funding: panel of 3, quorum 2, 60-second windows, default refunds the client.
2. [Client funds 10 XLM](https://stellar.expert/explorer/testnet/tx/11f47e1700a25c9cbff456b91aed72c2d663af33852afb35d71bd7558692c2e1), [opens a dispute](https://stellar.expert/explorer/testnet/tx/2f18c387bad4fb63ff2158b389c1b726f20bf627ff41229d2aaacf008f6443fb), and a bystander [opens the case](https://stellar.expert/explorer/testnet/tx/d46a4af3a352f20970a787e031750c6cf10b74cfdf6faad77f97863e1f89a7b2).
3. Evidence from the [client](https://stellar.expert/explorer/testnet/tx/41bfa9fc9bd18d13b2b5f9cd27499ad8aa7b3c848ab89fca68985a7b4f30688d) and the [freelancer](https://stellar.expert/explorer/testnet/tx/0d1fa45e32072484369c9d3ed5721fbbe19ae652a5f5dd42bf4fcc3bf8156e21), each with a sha256 of the file.
4. After the evidence window, panel members [1](https://stellar.expert/explorer/testnet/tx/4c004aebf0634767212105a538e8fcd65bf8b12ce5c9d7f66a6e54b48029d125) and [3](https://stellar.expert/explorer/testnet/tx/b0de7cad2b1f81cb74ad75ccbc6b5a4dc3ac6b7aa39949a53d5b1d624fec3a62) vote 70/30 for the freelancer.
5. [Execute](https://stellar.expert/explorer/testnet/tx/bb3314f4bcb1638ee3de2ee9f31419c74eb9e43706831cdaf01c8e80a69a5789), sent by an account with no role. Laudo calls the escrow's `resolve_dispute` as its resolver; the escrow pays 6.979 XLM to the freelancer, 2.991 XLM to the client and its 0.03 XLM fee to Trustless Work.

No person held a key that could move the money on their own.

## A silent panel: the default is paid on time

Same Laudo contract, a new escrow
([CCWX2FZYXMAFR46RC2RE2B4DGFJEH3WXQDAX4VRK3UJ4DYK6R7CNW76D](https://stellar.expert/explorer/testnet/contract/CCWX2FZYXMAFR46RC2RE2B4DGFJEH3WXQDAX4VRK3UJ4DYK6R7CNW76D)),
run with `SILENT=1 LAUDO_ID=CDGW… ASSET=xlm`.

1. [Terms registered](https://stellar.expert/explorer/testnet/tx/fd40b09a3a306d618a966501707c966a024d5bd8fab1f8a9e2562f5ae7eed160) before funding, default refunds the client.
2. [Funded](https://stellar.expert/explorer/testnet/tx/427bddf2616e9a16a0d1afdf4744b7aa0f359124d6bcbdc3e6f7c44345aae59c), [disputed](https://stellar.expert/explorer/testnet/tx/e3ac09ecc5517b4c4ccbc4e058ae11e797af12d59acf71319d7a43428d3fd54e), [case opened](https://stellar.expert/explorer/testnet/tx/d88e247271cacd51633362af73d653baf1da3bf2fac1117df5c5eb47556ebb3c), evidence from [both](https://stellar.expert/explorer/testnet/tx/df9ce1ea32453a7d128c0b9e92f7f8c73138dde26e5fd93489bb9c710fd5cdd7) [sides](https://stellar.expert/explorer/testnet/tx/3eda16e88cc7381b0df94f0ef74c6fa1b520ea6fe90074cefef3f56edc14de2c).
3. No panel member votes. After the voting window, a bystander [executes](https://stellar.expert/explorer/testnet/tx/fdae47466da896a2e855dac4f4e2de62bee9d0fc4e4455a3077dafb320a0e894): outcome `DefaultApplied`, the client gets 9.97 XLM back.

The money does not stay locked when the panel goes quiet.

## A real wallet casts the deciding vote, from the web app

12 Dec 2026. `scripts/demo-case.sh` put a person's Varial wallet on a 3-member panel
([escrow CCSBO7OGQDAZ7WSJ3UG36F2EES6M4IFMLFNXCKCEB4C7BJA5C4XYCZWF](https://stellar.expert/explorer/testnet/contract/CCSBO7OGQDAZ7WSJ3UG36F2EES6M4IFMLFNXCKCEB4C7BJA5C4XYCZWF),
[case file](https://phoenix-2203.github.io/laudo/#/case/CCSBO7OGQDAZ7WSJ3UG36F2EES6M4IFMLFNXCKCEB4C7BJA5C4XYCZWF)).
One member had voted 70/30. The person connected Varial on the live site, cast the
matching vote, and pressed Settle the case, signing both in Varial. Outcome
`PanelDecision`: 7 XLM to the provider, 3 XLM to the client, before the 0.3% fee.

## A passkey wallet votes, from the live site

12 Dec 2026. `scripts/passkey-e2e.py https://phoenix-2203.github.io/laudo` drove the live
site in Chrome with a virtual passkey authenticator:

1. Created a passkey and, through Passkey Kit, a smart wallet secured only by it:
   [CAVEE4HLDDW7ATHGRZMZOD7P6ORX44IWYJ5LSINPVHX7D6NUM7VBEXX4](https://stellar.expert/explorer/testnet/contract/CAVEE4HLDDW7ATHGRZMZOD7P6ORX44IWYJ5LSINPVHX7D6NUM7VBEXX4).
2. `demo-case.sh` put that wallet on a panel
   ([escrow CAYKZ57VU3PD4Z2UWPJSI7VD46LVSNLFB7QE4SGF23BTBETRSJLNNNN6](https://stellar.expert/explorer/testnet/contract/CAYKZ57VU3PD4Z2UWPJSI7VD46LVSNLFB7QE4SGF23BTBETRSJLNNNN6),
   [case file](https://phoenix-2203.github.io/laudo/#/case/CAYKZ57VU3PD4Z2UWPJSI7VD46LVSNLFB7QE4SGF23BTBETRSJLNNNN6)).
3. The wallet cast the deciding 70/30 vote and settled the case, each signed with the passkey.
4. After a reload, signing in with the same passkey found the same wallet.

The panel member never held a secret key, an extension or any XLM.

## The same escrow today, with ordinary resolvers

An escrow with three resolver keys is [funded](https://stellar.expert/explorer/testnet/tx/a13cc63f029ae00029740be2825a6392cac57a6951c6250c08141892892eff0a) and [disputed](https://stellar.expert/explorer/testnet/tx/fe5ea1d50bdd57ec79dc15c2582011eacc769eafae0ea65c32d5d120db52b430).
Then [one resolver, alone, sends 9.97 XLM to an account outside the deal](https://stellar.expert/explorer/testnet/tx/b3fb8052f69a788dd52ac72ea8eaf1ed82b5f83c138e074676714a18b6763eaa).
The other two resolvers were never asked.

## Note on the asset

The escrow pays a 0.3% fee to Trustless Work's fee account
(`GBWWSOATPLIC72ZBOIM7WJCT7VCAHNWW4QUBZ2H4FORMCCIUM5ZVKSZN`). That account did not
exist on testnet, so any USDC payout would fail on the fee transfer. The script's
`ASSET=xlm` mode creates it with friendbot and uses testnet XLM, which needs no
trustline. With Trustless Work's API and testnet USDC the flow is the same.
