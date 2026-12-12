#!/usr/bin/env bash
# Sets up a live testnet case where a real person (any Varial/Freighter wallet) sits
# on the panel and casts the deciding vote from the web app.
#
# Usage: MEMBER=G... LAUDO_ID=C... ./scripts/demo-case.sh
#   MEMBER    the person's Stellar address (G...) or smart wallet (C..., e.g. a passkey wallet)
#   LAUDO_ID  a deployed Laudo (see docs/testnet-run.md)
#   VOTE_SECS how long the person has to vote (default 2 hours)
#
# The case is left in the voting window with one matching vote needed:
# panel member 2 has voted 70/30 for the provider. The person votes the same
# in the app to reach quorum, then anyone presses Settle.
# Uses testnet XLM and the identities created by scripts/testnet-e2e.sh.
set -euo pipefail
shopt -s inherit_errexit

NET=testnet
S="${STELLAR:-stellar}"
: "${MEMBER:?set MEMBER to the G... address of the panel member}"
: "${LAUDO_ID:?set LAUDO_ID to a deployed Laudo contract}"
LAUDO=$LAUDO_ID
EVIDENCE_SECS=60
VOTE_SECS="${VOTE_SECS:-7200}"
AMOUNT=100000000
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ESC_WASM="$ROOT/vendor/trustless-work/escrow_single_release_v2.wasm"
X="https://stellar.expert/explorer/testnet"
APP="${APP:-https://phoenix-2203.github.io/laudo}"
TW_FEE=GBWWSOATPLIC72ZBOIM7WJCT7VCAHNWW4QUBZ2H4FORMCCIUM5ZVKSZN

say()  { printf '\n\033[1;36m== %s\033[0m\n' "$*" >&2; }
ok()   { printf '\033[1;32m   %s\033[0m\n' "$*" >&2; }
addr() { "$S" keys public-key "$1"; }
inv()  { local src="$1" id="$2"; shift 2; "$S" contract invoke --id "$id" --source "$src" --network "$NET" -- "$@"; }
view() { local id="$1"; shift; "$S" contract invoke --id "$id" --source deployer --network "$NET" --send=no -- "$@"; }
exists() { curl -sf "https://horizon-testnet.stellar.org/accounts/$1" >/dev/null; }

for k in deployer admin platform client freelancer panel2 panel3 bystander; do
  "$S" keys public-key "$k" >/dev/null 2>&1 || "$S" keys generate "$k" --network "$NET" --fund >/dev/null
done
CLIENT=$(addr client); FREELANCER=$(addr freelancer); ADMIN=$(addr admin); PLATFORM=$(addr platform)
P2=$(addr panel2); P3=$(addr panel3)

say "Panel member $MEMBER"
case "$MEMBER" in
  C*) ok "a smart wallet (for example a passkey wallet); it needs no XLM" ;;
  *)  exists "$MEMBER" || { curl -sf "https://friendbot.stellar.org/?addr=$MEMBER" >/dev/null; ok "funded with 10,000 testnet XLM"; } ;;
esac
exists "$TW_FEE" || curl -sf "https://friendbot.stellar.org/?addr=$TW_FEE" >/dev/null
XLM=$("$S" contract id asset --asset native --network "$NET")

say "Escrow with Laudo as its only dispute resolver"
ESC=$("$S" contract deploy --wasm "$ESC_WASM" --source deployer --network "$NET" -- \
      --admin "$ADMIN" --approved_wasm_hash 0000000000000000000000000000000000000000000000000000000000000000)
inv admin "$ESC" initialize_escrow --escrow_properties "$(jq -nc \
  --arg c "$CLIENT" --arg f "$FREELANCER" --arg p "$PLATFORM" --arg a "$ADMIN" --arg t "$XLM" \
  --arg r "$LAUDO" --arg amt "$AMOUNT" '{
    engagement_id:"laudo-demo", title:"Website redesign", description:"Laudo demo case",
    roles:{approvers:[$c], service_providers:[$f], platform:$p, release_signers:[$c],
           dispute_resolvers:[$r], receiver:$f, admin:$a, observers:[]},
    amount:$amt, platform_fee:0,
    milestones:[{description:"Ship the new homepage", status:"Pending", evidence:"",
                 approvals:{target:1, approval_count:0, approved_by:[]}}],
    dispute:{is_disputed:false, reason:"", resolved:false},
    released:false, trustline:{address:$t}, receiver_memo:0 }')" >/dev/null
ok "$ESC"

say "Terms: panel of you + 2, quorum 2, evidence 1 minute, voting $((VOTE_SECS / 60)) minutes"
inv admin "$LAUDO" register --escrow "$ESC" --terms "$(jq -nc --arg m "$MEMBER" --arg p2 "$P2" --arg p3 "$P3" \
  --arg c "$CLIENT" --arg f "$FREELANCER" --argjson e "$EVIDENCE_SECS" --argjson v "$VOTE_SECS" \
  '{panel:[$m,$p2,$p3], quorum:2, evidence_secs:$e, vote_secs:$v, default_split:{($c):10000, ($f):0}}')" >/dev/null

say "Fund 10 XLM, dispute, open the case, file evidence"
inv client "$ESC" fund_escrow --signer "$CLIENT" --expected_escrow "$(view "$ESC" get_escrow)" --amount "$AMOUNT" >/dev/null
inv client "$ESC" dispute_escrow --signer "$CLIENT" --reason "Homepage shipped late and broken on mobile" >/dev/null
inv bystander "$LAUDO" open_case --escrow "$ESC" >/dev/null
inv client     "$LAUDO" file_evidence --escrow "$ESC" --party "$CLIENT"     --uri "ipfs://mobile-bug-report" --sha256 "$(printf 'mobile-bug-report' | sha256sum | cut -d' ' -f1)" >/dev/null
inv freelancer "$LAUDO" file_evidence --escrow "$ESC" --party "$FREELANCER" --uri "ipfs://delivery-log"     --sha256 "$(printf 'delivery-log' | sha256sum | cut -d' ' -f1)" >/dev/null

say "Wait for the evidence window to close"
sleep $((EVIDENCE_SECS + 10))

inv panel2 "$LAUDO" vote --escrow "$ESC" --member "$P2" \
  --split "$(jq -nc --arg c "$CLIENT" --arg f "$FREELANCER" '{($f):7000, ($c):3000}')" --reason_uri "ipfs://reason-2" >/dev/null
ok "panel member 2 voted: provider 70%, client 30%"

say "Ready"
echo "   Case   $APP/#/case/$ESC"
echo "   Escrow $X/contract/$ESC"
echo "$ESC"
