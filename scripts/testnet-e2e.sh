#!/usr/bin/env bash
# Laudo end-to-end on Stellar testnet.
#
#   1. Deploy Laudo.
#   2. Create a Trustless Work v2 single-release escrow whose ONLY dispute
#      resolver is the Laudo contract (via Trustless Work's API if TW_API_KEY
#      is set, otherwise by deploying Trustless Work's own escrow wasm, unmodified).
#   3. Register terms, fund 10 USDC, dispute, file evidence, panel votes 2-of-3,
#      execute. Execute is sent by an account with no role at all.
#
# Requirements: stellar CLI v25.2+ (tested syntax: v30.0.1), curl, jq.
# Optional: TW_API_KEY (format id.secret) for Trustless Work's API.
# You will be asked once to get 10 testnet USDC from https://faucet.circle.com
#
# Usage: ./scripts/testnet-e2e.sh            (happy path)
#        ATTACK=1 ./scripts/testnet-e2e.sh   (also show today's single-resolver attack; needs 10 more USDC)
#        ASSET=xlm ./scripts/testnet-e2e.sh  (use testnet XLM: no faucet, no trustlines)
#        SILENT=1 ...                        (panel never votes: the default split is paid after the deadline)
#        LAUDO_ID=C... ...                   (reuse a deployed Laudo instead of deploying a new one)
#
# The escrow pays a 0.3% fee to Trustless Work's fee account. If that account does
# not exist on testnet (testnet is reset from time to time), a USDC payout fails, so
# ASSET=xlm creates it with friendbot first. XLM needs no trustline.
set -euo pipefail
shopt -s inherit_errexit

NET=testnet
S="${STELLAR:-stellar}"
USDC_ISSUER="${USDC_ISSUER:-GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5}"
TW_API="${TW_API:-https://beta.api.trustlesswork.com}"
WINDOW=60            # evidence and voting windows, seconds (minimum Laudo allows)
AMOUNT_UNITS=10      # USDC
AMOUNT_STROOPS=100000000
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LAUDO_WASM="$ROOT/target/wasm32v1-none/release/laudo.wasm"
ESC_WASM="$ROOT/vendor/trustless-work/escrow_single_release_v2.wasm"
X="https://stellar.expert/explorer/testnet"
ASSET="${ASSET:-usdc}"
TW_FEE=GBWWSOATPLIC72ZBOIM7WJCT7VCAHNWW4QUBZ2H4FORMCCIUM5ZVKSZN

say()  { printf '\n\033[1;36m== %s\033[0m\n' "$*" >&2; }
ok()   { printf '\033[1;32m   %s\033[0m\n' "$*" >&2; }
warn() { printf '\033[1;33m   %s\033[0m\n' "$*" >&2; }
dec()  { awk -v n="$1" 'BEGIN{printf "%.4f", n/10000000}'; }
addr() { "$S" keys public-key "$1"; }
inv()  { local src="$1" id="$2"; shift 2; "$S" contract invoke --id "$id" --source "$src" --network "$NET" -- "$@"; }
view() { local id="$1"; shift; "$S" contract invoke --id "$id" --source deployer --network "$NET" --send=no -- "$@"; }

command -v jq >/dev/null || { echo "jq is required"; exit 1; }

say "Build Laudo"
( cd "$ROOT" && "$S" contract build >/dev/null )
ok "$LAUDO_WASM"

say "Identities (funded with testnet XLM by friendbot)"
for k in deployer admin platform client freelancer panel1 panel2 panel3 bystander; do
  "$S" keys generate "$k" --network "$NET" --fund --overwrite >/dev/null 2>&1 || "$S" keys fund "$k" --network "$NET" >/dev/null 2>&1 || true
  printf '   %-10s %s\n' "$k" "$(addr "$k")"
done
CLIENT=$(addr client); FREELANCER=$(addr freelancer); ADMIN=$(addr admin); PLATFORM=$(addr platform)
P1=$(addr panel1); P2=$(addr panel2); P3=$(addr panel3)

if [ "$ASSET" = "xlm" ]; then
  say "Asset: testnet XLM"
  SYM=XLM
  USDC_SAC=$("$S" contract id asset --asset native --network "$NET")
  "$S" contract asset deploy --asset native --source deployer --network "$NET" >/dev/null 2>&1 || true
  if ! curl -sf "https://horizon-testnet.stellar.org/accounts/$TW_FEE" >/dev/null; then
    curl -sf "https://friendbot.stellar.org/?addr=$TW_FEE" >/dev/null && ok "created Trustless Work's fee account on testnet with friendbot"
  fi
  ok "XLM contract $USDC_SAC"
  bal() { view "$USDC_SAC" balance --id "$1" | tr -d '"'; }
else
SYM=USDC
say "USDC trustlines"
for k in client freelancer; do
  "$S" tx new change-trust --source "$k" --line "USDC:$USDC_ISSUER" --network "$NET" >/dev/null && ok "$k trusts USDC"
done
USDC_SAC=$("$S" contract id asset --asset "USDC:$USDC_ISSUER" --network "$NET")
ok "USDC contract $USDC_SAC"

bal() { view "$USDC_SAC" balance --id "$1" | tr -d '"'; }
need=$AMOUNT_STROOPS; [ "${ATTACK:-0}" = "1" ] && need=$((2 * AMOUNT_STROOPS))
while [ "$(bal "$CLIENT")" -lt "$need" ]; do
  warn "Client needs $((need / 10000000)) testnet USDC. Open https://faucet.circle.com, pick Stellar, paste:"
  warn "$CLIENT"
  read -r -p "   Press Enter once it has arrived... " _
done
ok "client holds $(( $(bal "$CLIENT") / 10000000 )) USDC"
fi

if [ -n "${LAUDO_ID:-}" ]; then
  LAUDO=$LAUDO_ID; say "Using deployed Laudo"
else
  say "Deploy Laudo"
  LAUDO=$("$S" contract deploy --wasm "$LAUDO_WASM" --source deployer --network "$NET")
fi
ok "Laudo $LAUDO   $X/contract/$LAUDO"

# ---- create an escrow whose only dispute resolver is Laudo ----
deploy_escrow_direct() {   # $1 = JSON array of dispute resolvers
  local esc
  esc=$("$S" contract deploy --wasm "$ESC_WASM" --source deployer --network "$NET" -- \
        --admin "$ADMIN" --approved_wasm_hash 0000000000000000000000000000000000000000000000000000000000000000)
  inv admin "$esc" initialize_escrow --escrow_properties "$(jq -nc \
    --arg c "$CLIENT" --arg f "$FREELANCER" --arg p "$PLATFORM" --arg a "$ADMIN" \
    --arg t "$USDC_SAC" --argjson r "$1" --arg amt "$AMOUNT_STROOPS" '{
      engagement_id:"laudo-e2e", title:"Logo design", description:"Laudo testnet run",
      roles:{approvers:[$c], service_providers:[$f], platform:$p, release_signers:[$c],
             dispute_resolvers:$r, receiver:$f, admin:$a, observers:[]},
      amount:$amt, platform_fee:0,
      milestones:[{description:"Deliver 3 logo concepts", status:"Pending", evidence:"",
                   approvals:{target:1, approval_count:0, approved_by:[]}}],
      dispute:{is_disputed:false, reason:"", resolved:false},
      released:false, trustline:{address:$t}, receiver_memo:0 }')" >/dev/null
  echo "$esc"
}

deploy_escrow_tw_api() {   # Trustless Work API, signed by admin
  local body resp xdr signed id
  body=$(jq -nc --arg s "$ADMIN" --arg c "$CLIENT" --arg f "$FREELANCER" --arg p "$PLATFORM" \
    --arg a "$ADMIN" --arg r "$LAUDO" --arg i "$USDC_ISSUER" --argjson amt "$AMOUNT_UNITS" '{
      signer:$s, engagementId:"laudo-e2e", title:"Logo design", description:"Laudo testnet run",
      roles:{approvers:[$c], serviceProviders:[$f], platform:$p, releaseSigners:[$c],
             disputeResolvers:[$r], receiver:$f, admin:$a, observers:[]},
      amount:$amt, platformFee:0, trustline:{symbol:"USDC", address:$i},
      milestones:[{description:"Deliver 3 logo concepts"}] }')
  resp=$(curl -sS -X POST "$TW_API/escrow/single-release/v2/deploy" \
          -H "x-api-key: $TW_API_KEY" -H 'content-type: application/json' -d "$body")
  xdr=$(echo "$resp" | jq -r '.unsignedXdr // empty')
  if [ -z "$xdr" ]; then
    warn "Trustless Work API refused the deploy:"; echo "$resp" | jq . >&2 || echo "$resp" >&2
    return 1
  fi
  id=$(echo "$resp" | jq -r '.contractId')
  signed=$(echo "$xdr" | "$S" tx sign --sign-with-key admin --network "$NET")
  curl -sS -X POST "$TW_API/stellar/send-transaction" -H "x-api-key: $TW_API_KEY" \
       -H 'content-type: application/json' -d "$(jq -nc --arg x "$signed" '{signedXdr:$x}')" >/dev/null
  sleep 8
  echo "$id"
}

say "Create a Trustless Work v2 escrow with Laudo as its only dispute resolver"
ESC=""
if [ -n "${TW_API_KEY:-}" ]; then
  ESC=$(deploy_escrow_tw_api) && ok "Deployed through Trustless Work's API (contract resolver accepted)" \
    || warn "Falling back to Trustless Work's own escrow wasm, deployed directly"
fi
if [ -z "$ESC" ]; then
  ESC=$(deploy_escrow_direct "[\"$LAUDO\"]")
  ok "Deployed Trustless Work v2 escrow wasm (unmodified, see vendor/trustless-work/SOURCE.md)"
fi
ok "Escrow $ESC   $X/contract/$ESC"

say "Register terms (before funding): panel of 3, quorum 2, ${WINDOW}s windows, default = refund client"
inv admin "$LAUDO" register --escrow "$ESC" --terms "$(jq -nc --arg p1 "$P1" --arg p2 "$P2" --arg p3 "$P3" \
  --arg c "$CLIENT" --arg f "$FREELANCER" --argjson w "$WINDOW" \
  '{panel:[$p1,$p2,$p3], quorum:2, evidence_secs:$w, vote_secs:$w, default_split:{($c):10000, ($f):0}}')" >/dev/null
ok "terms locked"

say "Fund 10 $SYM and open a dispute"
inv client "$ESC" fund_escrow --signer "$CLIENT" --expected_escrow "$(view "$ESC" get_escrow)" --amount "$AMOUNT_STROOPS" >/dev/null
inv client "$ESC" dispute_escrow --signer "$CLIENT" --reason "Logo not delivered" >/dev/null
inv bystander "$LAUDO" open_case --escrow "$ESC" >/dev/null
ok "case open; escrow holds $(( $(bal "$ESC") / 10000000 )) $SYM"

say "Evidence"
inv client     "$LAUDO" file_evidence --escrow "$ESC" --party "$CLIENT"     --uri "ipfs://client-brief" --sha256 "$(printf 'client-brief' | sha256sum | cut -d' ' -f1)" >/dev/null
inv freelancer "$LAUDO" file_evidence --escrow "$ESC" --party "$FREELANCER" --uri "ipfs://drafts-v3"    --sha256 "$(printf 'drafts-v3' | sha256sum | cut -d' ' -f1)" >/dev/null
ok "2 filings"

say "Wait for the evidence window to close (${WINDOW}s)"
sleep $((WINDOW + 10))

if [ "${SILENT:-0}" = "1" ]; then
  say "The panel stays silent; wait for the voting window to close (${WINDOW}s)"
  sleep $((WINDOW + 10))
else
VERDICT=$(jq -nc --arg c "$CLIENT" --arg f "$FREELANCER" '{($f):7000, ($c):3000}')
say "Panel votes 70/30 for the freelancer (2 of 3)"
inv panel1 "$LAUDO" vote --escrow "$ESC" --member "$P1" --split "$VERDICT" --reason_uri "ipfs://reason-1" >/dev/null
inv panel3 "$LAUDO" vote --escrow "$ESC" --member "$P3" --split "$VERDICT" --reason_uri "ipfs://reason-3" >/dev/null
ok "2 votes"
fi

F0=$(bal "$FREELANCER"); C0=$(bal "$CLIENT")
say "Execute, sent by a bystander with no role and no key that matters"
inv bystander "$LAUDO" execute --escrow "$ESC"
ok "freelancer received $(dec $(( $(bal "$FREELANCER") - F0 ))) $SYM, client got back $(dec $(( $(bal "$CLIENT") - C0 ))) $SYM (after Trustless Work's 0.3% fee)"
ok "Case record:  $(view "$LAUDO" get_case --escrow "$ESC" | jq -c '{outcome, paid}')"

if [ "${ATTACK:-0}" = "1" ]; then
  say "Today's risk: an escrow with three ordinary resolvers"
  for k in resolver1 resolver2 resolver3 thief; do "$S" keys generate "$k" --network "$NET" --fund --overwrite >/dev/null 2>&1 || true; done
  [ "$ASSET" = "xlm" ] || "$S" tx new change-trust --source thief --line "USDC:$USDC_ISSUER" --network "$NET" >/dev/null
  R1=$(addr resolver1); THIEF=$(addr thief); T0=$(bal "$THIEF")
  ESC2=$(deploy_escrow_direct "[\"$R1\",\"$(addr resolver2)\",\"$(addr resolver3)\"]")
  inv client "$ESC2" fund_escrow --signer "$CLIENT" --expected_escrow "$(view "$ESC2" get_escrow)" --amount "$AMOUNT_STROOPS" >/dev/null
  inv client "$ESC2" dispute_escrow --signer "$CLIENT" --reason "Logo not delivered" >/dev/null
  inv resolver1 "$ESC2" resolve_dispute --dispute_resolver "$R1" --distributions "{\"$THIEF\":\"$AMOUNT_STROOPS\"}" >/dev/null
  warn "resolver1 alone sent $(dec $(( $(bal "$THIEF") - T0 ))) $SYM to an outside account   $X/contract/$ESC2"
fi

say "Done"
echo "   Laudo  $X/contract/$LAUDO"
echo "   Escrow   $X/contract/$ESC"
