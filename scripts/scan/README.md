# Mainnet scan

How the README's mainnet totals were measured (12 Dec 2026). Read-only: public Horizon and RPC, no keys.

Every Trustless Work escrow pays Trustless Work's fee account when money is released or a dispute is
resolved, so that account's history lists every escrow that has moved money.

```sh
npm install
node fees.mjs > fee_ops.json   # every payment into Trustless Work's mainnet fee account (Horizon)
node opsdetail.mjs              # which escrow and function paid each fee  -> fee_ops_detail.json
node state.mjs                  # each escrow's roles, amount and balance (RPC) -> escrows.json
node state2.mjs                 # retry the escrows a busy RPC refused
python3 analyze.py              # totals only
```

The data files hold public addresses, so they are not committed. `analyze.py` prints totals only.
