#!/usr/bin/env bash
# Deploy script for the VPS. Run from the repo root on the server.
# Prereqs: Node 24, Caddy installed, systemd unit installed (see README).
set -euo pipefail

cd "$(dirname "$0")/.."

npm ci
npm run build

sudo mkdir -p /var/lib/forty-two
sudo systemctl restart forty-two
sudo systemctl reload caddy || true

curl -fsS "http://localhost:${PORT:-3001}/healthz" && echo " — healthy"