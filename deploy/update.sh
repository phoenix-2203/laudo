#!/usr/bin/env bash
# Pull Laudo and restart the server if anything changed. Run hourly by laudo-update.timer.
set -euo pipefail
DIR=/opt/laudo
old=$(git -C "$DIR" rev-parse HEAD)
git -C "$DIR" pull -q --ff-only
[ "$old" = "$(git -C "$DIR" rev-parse HEAD)" ] && exit 0
(cd "$DIR/deploy/server" && npm ci --omit=dev --no-audit --no-fund --loglevel=error)
(cd "$DIR/scripts/testnet" && npm ci --omit=dev --no-audit --no-fund --loglevel=error)
systemctl restart laudo-api
echo "Updated to $(git -C "$DIR" log -1 --format='%h %s')"
