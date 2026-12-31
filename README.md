# Texas 42 — internet-playable web app

A web app for the family game of Texas 42, played with a double-six domino
set. Four players join online from their phones or browsers using a room
code; two fixed partnerships ("us" vs. "them") bid, call trumps, and play
seven tricks per hand. First partnership to seven marks wins.

The complete rule set lives in [`GAME_RULES.md`](GAME_RULES.md) — it is the
source of truth for the engine.

## Stack

- `core/` — pure TypeScript rules engine (no DOM, no I/O).
- `server/` — Node + Express + socket.io, SQLite persistence, server-
  authoritative actions, per-client filtered views.
- `web/` — React + Vite client, mobile-first.
- `e2e/` — Playwright scenarios.
- `deploy/` — Caddyfile + systemd unit for the VPS.

## Run it locally

Requires Node 24 (see `.nvmrc`).

```bash
npm install
npm run dev
```

Open http://localhost:5173, create a game, share the room code (or link),
and have three more players join. The game starts when all four seats are
ready.

## Test

```bash
npm test          # rules-engine tests (one per rule clause), server tests, soak
npm run test:e2e  # Playwright: full hand, Nello, all-pass, disconnect, abandon
npm run ci        # typecheck + lint + test
```

## Deploy

Target: a small VPS (~$5/mo) with a domain pointed at it, Caddy for
auto-TLS and WebSocket proxying, the app under systemd with the SQLite
volume persisted.

For a fresh Ubuntu 24.04 VPS, `deploy/setup-vps.sh` automates the steps
below (it still needs DNS pointed at the server and, for a private repo,
a deploy key on the VPS).

1. On the VPS: install Node 24, clone the repo, `npm ci && npm run build`.
2. Copy `deploy/forty-two.service` to `/etc/systemd/system/`, edit
   `WorkingDirectory` and `User`, then `systemctl enable --now forty-two`.
3. Install Caddy, drop `deploy/Caddyfile` in `/etc/caddy/`, edit the domain,
   `systemctl reload caddy`. Firewall allows 80/443 only.
4. Health check: `GET https://<domain>/healthz`.

### Automatic deploys

The GitHub Actions workflow runs `npm run ci` for every push to `main` and,
only if the checks pass, deploys that commit to the VPS and verifies
`http://localhost:3001/healthz`. Configure these repository Actions secrets
under **Settings → Secrets and variables → Actions**:

- `DEPLOY_HOST` — VPS hostname or IP.
- `DEPLOY_USER` — SSH account with non-interactive `sudo` permission to run
  the deployment commands.
- `DEPLOY_SSH_KEY` — private key for that account; never commit it.
- `DEPLOY_KNOWN_HOSTS` — verified SSH host-key line(s) for the VPS.

The SSH account needs to be able to run the workflow's `sudo -n -u fortytwo`
commands and restart the `forty-two` systemd service without prompting for a
password. Use a dedicated deployment account/key where practical. Until these
secrets and permissions are configured, CI can pass but the deploy job will
fail.

Environment (port, SQLite path, origin allow-list) is read from the
environment / a `.env` file outside the repo — never committed.
