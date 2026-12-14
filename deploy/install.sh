#!/usr/bin/env bash
# Laudo's optional server on a fresh Ubuntu or Debian VPS, for Stellar testnet.
#
#   curl -fsSL https://raw.githubusercontent.com/phoenix-2203/laudo/main/deploy/install.sh | sudo bash
#
# Installs Node 22 and Caddy, puts the repo in /opt/laudo, and starts:
#   laudo-api       the fee relayer, public panel list and case index (127.0.0.1, port 8797 or the next free one)
#   laudo-keeper    closes ready cases every minute and updates the case index
#   laudo-update    pulls the repo every hour and restarts if it changed
# Caddy serves it over HTTPS at <your-ip-with-dashes>.sslip.io, or at LAUDO_HOST if you set one:
#   curl -fsSL …/install.sh | sudo LAUDO_HOST=api.example.com bash
# Run it again any time: it updates in place. It never asks for or prints a secret key; the
# relayer's testnet key is made on this machine in /var/lib/laudo and stays there.
set -euo pipefail

REPO=https://github.com/phoenix-2203/laudo.git
DIR=/opt/laudo
DATA=/var/lib/laudo
say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
# Laudo's own health answer names the network and Laudo's contract; anything else is another app.
is_laudo() { curl -fsS --max-time 10 "$1/health" 2>/dev/null | grep -q '"laudo":"C'; }

[ "$(id -u)" = 0 ] || { echo "Run it as root: curl … | sudo bash"; exit 1; }
. /etc/os-release
case "${ID:-}${ID_LIKE:-}" in *debian*|*ubuntu*) ;; *) echo "This script is for Ubuntu or Debian."; exit 1 ;; esac

say "1/6 Packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq git curl ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https >/dev/null
if ! node -v 2>/dev/null | grep -qE '^v(2[2-9]|[3-9][0-9])'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null
  apt-get install -y -qq nodejs >/dev/null
fi
echo "node $(node -v)"

say "2/6 Laudo"
id laudo >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin laudo
install -d -o laudo -g laudo -m 700 "$DATA"
if [ -d "$DIR/.git" ]; then git -C "$DIR" pull -q --ff-only; else git clone -q --depth 1 "$REPO" "$DIR"; fi
(cd "$DIR/deploy/server" && npm ci --omit=dev --no-audit --no-fund --loglevel=error)
(cd "$DIR/scripts/testnet" && npm ci --omit=dev --no-audit --no-fund --loglevel=error)
git -C "$DIR" log -1 --format='at %h, %s'

say "3/6 Services"
# Keep the port from an earlier install; otherwise take the first free one from 8797.
PORT=$(sed -n 's/^Environment=PORT=//p' /etc/systemd/system/laudo-api.service 2>/dev/null || true)
systemctl stop laudo-api 2>/dev/null || true
if [ -z "$PORT" ] || ss -ltnH "sport = :$PORT" | grep -q .; then
  PORT=8797
  while ss -ltnH "sport = :$PORT" | grep -q .; do PORT=$((PORT + 1)); done
fi
echo "port $PORT"
cat > /etc/systemd/system/laudo-api.service <<EOF
[Unit]
Description=Laudo server (testnet relayer, panels, case index)
After=network-online.target
Wants=network-online.target

[Service]
User=laudo
Environment=LAUDO_DATA=$DATA
Environment=PORT=$PORT
Environment=NODE_ENV=production
WorkingDirectory=$DIR/deploy/server
ExecStart=/usr/bin/node server.mjs
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=$DATA

[Install]
WantedBy=multi-user.target
EOF
cat > /etc/systemd/system/laudo-keeper.service <<EOF
[Unit]
Description=Laudo keeper: close ready cases, update the case index

[Service]
Type=oneshot
User=laudo
Environment=KEEPER_STATE=$DATA/cases.json
WorkingDirectory=$DIR/scripts/testnet
ExecStart=/usr/bin/node keeper.mjs
TimeoutStartSec=300
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=$DATA
EOF
cat > /etc/systemd/system/laudo-keeper.timer <<EOF
[Unit]
Description=Run the Laudo keeper every minute

[Timer]
OnBootSec=1min
OnUnitInactiveSec=1min
AccuracySec=5s

[Install]
WantedBy=timers.target
EOF
cat > /etc/systemd/system/laudo-update.service <<EOF
[Unit]
Description=Update Laudo from GitHub

[Service]
Type=oneshot
ExecStart=/bin/bash $DIR/deploy/update.sh
EOF
cat > /etc/systemd/system/laudo-update.timer <<EOF
[Unit]
Description=Update Laudo from GitHub every hour

[Timer]
OnBootSec=5min
OnUnitActiveSec=1h
RandomizedDelaySec=5min

[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable --now laudo-api.service laudo-keeper.timer laudo-update.timer >/dev/null 2>&1
systemctl restart laudo-api.service

say "4/6 Waiting for the server"
for i in $(seq 1 40); do is_laudo "http://127.0.0.1:$PORT" && break; sleep 2; done
is_laudo "http://127.0.0.1:$PORT" || { journalctl -u laudo-api -n 30 --no-pager; echo "Laudo's server didn't start on port $PORT; the log is above."; exit 1; }
echo "Laudo is answering on 127.0.0.1:$PORT"

say "5/6 HTTPS"
IP=$(curl -fsS4 --max-time 10 https://api.ipify.org || hostname -I | awk '{print $1}')
HOST=${LAUDO_HOST:-$(echo "$IP" | tr . -).sslip.io}
busy443=$(ss -ltnpH 'sport = :443' 2>/dev/null | grep -v caddy || true)
if [ -n "$busy443" ]; then
  echo "Something other than Caddy already uses port 443:"
  echo "$busy443"
  echo "Point your existing web server at http://127.0.0.1:$PORT for https://$HOST, then send that address to Claude."
  CADDY=no
else
  if ! command -v caddy >/dev/null; then
    curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list
    apt-get update -qq && apt-get install -y -qq caddy >/dev/null
  fi
  mkdir -p /etc/caddy/sites
  printf '%s {\n\tencode gzip\n\treverse_proxy 127.0.0.1:%s\n}\n' "$HOST" "$PORT" > /etc/caddy/sites/laudo.caddy
  # Keep any sites already in the Caddyfile; drop only Caddy's stock welcome page.
  if grep -q '^:80 {' /etc/caddy/Caddyfile 2>/dev/null && grep -q 'root \* /usr/share/caddy' /etc/caddy/Caddyfile; then : > /etc/caddy/Caddyfile; fi
  grep -q 'import sites/\*' /etc/caddy/Caddyfile 2>/dev/null || echo 'import sites/*' >> /etc/caddy/Caddyfile
  if command -v ufw >/dev/null && ufw status | grep -q 'Status: active'; then ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; fi
  systemctl enable --now caddy >/dev/null 2>&1
  systemctl reload caddy || systemctl restart caddy
  CADDY=yes
fi

say "6/6 Checking https://$HOST"
ok=no
if [ "$CADDY" = yes ]; then
  for i in $(seq 1 30); do is_laudo "https://$HOST" && { ok=yes; break; }; sleep 4; done
fi
echo
if [ "$ok" = yes ]; then
  curl -fsS "https://$HOST/health"; echo
  printf '\n\033[1mLaudo server is up: https://%s\033[0m\nSend this address to Claude so the website can use it.\n' "$HOST"
else
  echo "Laudo runs locally, but https://$HOST doesn't answer as Laudo yet."
  echo "If another web server already serves that name, point it at http://127.0.0.1:$PORT instead."
  echo "Check that ports 80 and 443 are open in your provider's firewall, then run: curl -s https://$HOST/health"
  echo "Caddy's log: journalctl -u caddy -n 30 --no-pager"
fi
