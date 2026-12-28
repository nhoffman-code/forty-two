#!/usr/bin/env bash
#
# One-shot VPS setup for Texas 42 — Ubuntu 24.04.
#
# Run as root on a fresh server:
#
#     sudo bash deploy/setup-vps.sh
#
# Installs Node 24, Caddy, and the firewall rules, clones the repo, builds,
# and wires up the systemd service + Caddy for the domain below. Safe to
# re-run. Override the defaults with env vars, e.g.:
#
#     DOMAIN=game.example.com REPO_URL=git@github.com:me/forty-two.git \
#       sudo -E bash deploy/setup-vps.sh
set -euo pipefail

DOMAIN="${DOMAIN:-nathanhoffman.fyi}"
REPO_URL="${REPO_URL:-https://github.com/nhoffman-code/forty-two.git}"
APP_USER="fortytwo"
APP_DIR="/opt/forty-two"
DATA_DIR="/var/lib/forty-two"
NODE_MAJOR="24"

if [[ $EUID -ne 0 ]]; then
  echo "This script must run as root. Try: sudo bash $0" >&2
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive

echo "==> Base packages"
apt-get update -y
apt-get upgrade -y
apt-get install -y curl git ca-certificates gnupg build-essential python3 ufw \
  debian-keyring debian-archive-keyring apt-transport-https

echo "==> Service user + directories"
id -u "$APP_USER" &>/dev/null || useradd -m --shell /usr/sbin/nologin "$APP_USER"
mkdir -p "$APP_DIR" "$DATA_DIR"
chown "$APP_USER:$APP_USER" "$APP_DIR" "$DATA_DIR"

echo "==> Node ${NODE_MAJOR} (system-wide so /usr/bin/node exists)"
if [[ ! -x /usr/bin/node ]] || [[ "$(/usr/bin/node -v 2>/dev/null)" != "v${NODE_MAJOR}"* ]]; then
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | bash -
  apt-get install -y nodejs
fi
echo "    node $(/usr/bin/node -v)"

echo "==> Firewall (SSH first so we don't lock ourselves out, then web)"
ufw allow OpenSSH
# Open web ports explicitly. (The 'Nginx Full' ufw profile only exists when
# the nginx package is installed; this app uses Caddy, so use plain ports.)
ufw allow 80/tcp # HTTP — also used by Caddy's ACME TLS challenge
ufw allow 443/tcp # HTTPS
ufw --force enable

echo "==> Caddy"
if ! command -v caddy &>/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
    | gpg --batch --yes --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
    > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y
  apt-get install -y caddy
fi

echo "==> Clone the repo into $APP_DIR"
if [[ ! -d "$APP_DIR/.git" ]]; then
  # Works for a public repo, or a private repo whose deploy key is already
  # authorized for $APP_USER on GitHub.
  sudo -u "$APP_USER" git clone "$REPO_URL" "$APP_DIR"
fi
chown -R "$APP_USER:$APP_USER" "$APP_DIR"

echo "==> Build (npm ci + npm run build)"
sudo -u "$APP_USER" env "HOME=/home/$APP_USER" bash -c "cd '$APP_DIR' && npm ci && npm run build"

echo "==> systemd service"
cp "$APP_DIR/deploy/forty-two.service" /etc/systemd/system/forty-two.service
systemctl daemon-reload
systemctl enable --now forty-two

echo "==> Caddy config (domain: $DOMAIN)"
cp "$APP_DIR/deploy/Caddyfile" /etc/caddy/Caddyfile
sed -i "s|fortytwo.example.com|${DOMAIN}|g" /etc/caddy/Caddyfile
systemctl reload caddy || systemctl restart caddy

echo "==> Health check"
sleep 2
curl -fsS "http://localhost:3001/healthz" && echo " — app is healthy"

cat <<EOF

Done.
  App domain : $DOMAIN
  Local app  : http://localhost:3001 (behind Caddy)

Next: point DNS (an A record) for $DOMAIN at this server's IP, wait for it
to propagate, then verify TLS + the app end to end:

  curl -fsS https://$DOMAIN/healthz
EOF