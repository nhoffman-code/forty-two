# AGENTS.md — forty-two (Texas 42)

## Project purpose

Texas 42 — a trick-taking game played with a double-six domino set — as an
internet-playable web app. Four humans play online via room codes; two fixed
partnerships ("us" = seats 0 & 2 vs. "them" = seats 1 & 3). No bots in
gameplay: the game waits for all four seats.

## Source of truth

**`GAME_RULES.md` is the source of truth for every rule.** Read it in full
before touching rules logic. Any clarification, interpretation, or variant
decision gets appended to the `## Decisions` log at the bottom of
`GAME_RULES.md` — never coded silently. If a rule clause is ambiguous, flag
it there rather than guessing.

## Architecture map

- `core/` — pure rules engine. No DOM, no I/O, no timers. Domain model
  (`Tile`, `Suit`, `Deck`, `Hand`, `Trick`, `Contract`, `GameState`,
  `MatchState`), dealing, bidding ladder, trump call, legality engine,
  trick resolution, scoring, match play, Nello. Shared TypeScript types live
  here and are re-exported to `server/` and `web/`.
- `server/` — Node + Express + socket.io. Rooms (4–6 char codes), anonymous
  auth (session token in localStorage), server-authoritative actions
  validated through `core/`, per-client filtered views (own hand + public
  info only — no hidden-tile leaks), reconnect/resume, SQLite persistence,
  rate limiting, input validation, lobby expiry.
- `web/` — React + Vite client. Lobby UI, table UI (dominoes as CSS pips),
  bidding / trump-call / Nello / scoring flow UIs. Mobile-first.
- `e2e/` — Playwright scenarios (full hand, Nello, all-pass, disconnect,
  abandoned hand). Drives the real UI through a `window.__t42` test hook
  (`state` / `joined` / `send` / `error` / `token`); each page clears
  localStorage on load, and disconnect/resume reads the seat token from the
  hook (the page's in-memory session), not context-shared storage. The E2E
  server runs on :3099.
- `deploy/` — `setup-vps.sh` (one-shot VPS install), Caddyfile, systemd
  unit, and `deploy.sh` (redeploy) for the VPS.

## Run / test / lint commands

```bash
npm install            # install all workspaces
npm run dev            # build core, then server :3001 + Vite dev proxy
npm run build          # build core, server, web (in that order)
npm run typecheck      # build core, then tsc in every workspace
npm run lint           # eslint
npm run format         # prettier --write
npm test               # build core, then vitest (rules, server, web, soak)
npm run test:e2e       # playwright (builds core+web; server on :3099)
npm run ci             # typecheck + lint + test (CI also runs format + E2E)
```

Single test file: `npx vitest run core/test/bidding.test.ts`.
Single test by name: `npx vitest run -t "§5"`.

## Build & workspace resolution

`core/package.json` resolves `@forty-two/core` to the **built `dist/`**, not
`src/`. This is load-bearing: production runs plain `node` on the compiled
server, and Node's type-stripping cannot execute core's `.ts` source — its
`./types.js` imports do not resolve inside `src/`. tsx and vitest _can_ run
the source, which is exactly why the test suite stayed green while the
production server crash-looped with `ERR_MODULE_NOT_FOUND`.

Keep these intact:

- `npm run build` order is core → server → web.
- `dev`, `test`, `typecheck`, and the Playwright `webServer` all build core
  first (`npm run build -w core && …`).
- Do **not** point core's `main` / `exports` / `types` back at `src/`.

## Deployment

Live at **https://nathanhoffman.fyi** — Caddy (auto-TLS) reverse-proxies to
`localhost:3001`. Repo: **github.com/nhoffman-code/forty-two** (public).
VPS: Ubuntu 24.04; the app lives at `/opt/forty-two` running as user
`fortytwo`, SQLite at `/var/lib/forty-two`, supervised by the `forty-two`
systemd unit.

- **Fresh server:** `sudo bash deploy/setup-vps.sh` — installs Node 24,
  Caddy, and ufw (80/443), clones the repo, builds, enables the service,
  and configures Caddy for the domain. Idempotent / re-runnable. Point the
  domain's A record at the VPS first so Caddy can issue TLS.
- **Normal deployment:** pushes to `main` run `.github/workflows/deploy.yml`;
  the VPS deploy starts only after `npm run ci`, formatting, and Playwright E2E
  checks pass. Configure the
  `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`, and `DEPLOY_KNOWN_HOSTS`
  GitHub Actions secrets. The SSH account needs non-interactive sudo access
  for the workflow's `fortytwo` build commands and `forty-two` service restart.
  See `README.md` → Automatic deploys.
- **Manual redeploy (fallback):**
  `sudo -u fortytwo bash -c 'cd /opt/forty-two && git fetch origin main && git switch main && git pull --ff-only origin main && npm ci && npm run build'`
  then `sudo systemctl restart forty-two`. The automated deploy checks out a
  specific tested commit in detached-HEAD state.
- **Health:** `curl -fsS https://nathanhoffman.fyi/healthz`.

## Coding conventions

- TypeScript strict everywhere; **no `any`** (use `unknown` + narrowing).
- `core/` stays pure: no `Date.now()`, no `Math.random()` inside rules
  logic — randomness enters only through an injected RNG (shuffling) and the
  deterministic auto-player harness (test infrastructure only, never a
  feature).
- One test per rule clause of `GAME_RULES.md`, mapped by section number
  (test names start with `§N`).
- Server rejects illegal plays (prevention, not penalties — §11).
- Every state change on the server persists a snapshot and broadcasts a
  filtered `state` message.
- DOM/React code lives in `web/` only; socket protocol types are shared
  from `core/` so client and server cannot drift.

## Decisions log

Rule clarifications and variant decisions are appended to
`GAME_RULES.md` → `## Decisions`. Implementation-level decisions (stack
choices, protocol shape) live in this file under the same heading when they
matter beyond the code itself.

- **2026-12 — `core` resolves to its built `dist`, not `src`.** Production
  runs the compiled server under plain node, so `@forty-two/core` must point
  at built output; `dev`/`test`/`typecheck`/E2E build core first. Pointing
  it back at `src` crash-loops the production server (see "Build & workspace
  resolution").
- **2026-12 — the host is implicitly ready.** The lobby start control and
  server `onStart` treat `hostSeat` as ready; only the other three seats
  must ready up.
- **2026-12 — lobby seat swaps move host identity with the host player.**
  `hostSeat` follows the person who created the room; the numeric seat is
  only reassigned during the lobby swap.
- **2026-12 — stale room sessions are rejected.** A join token not belonging
  to the requested room must not consume a free seat or create a new identity.
- **2026-12 — Leave holds the active seat for reconnect.** It clears local
  session state and disconnects the socket, not release the seat in the room.
- **2026-12 — inactive-room cleanup uses 24 hours outside the lobby.** Lobbies
  retain the 30-minute expiry rule; playing/match-over rooms expire only after
  24 hours with no connected players.
- **2026-12 — Dev Mode requires server authorization.** The server compares
  the submitted password (`DevMode123`, held only in server code) and issues a
  12-hour opaque HttpOnly,
  Secure, SameSite=Strict cookie. The browser's localStorage flag only requests
  Dev Mode; the server status endpoint must validate the cookie before the UI
  or four-player harness is enabled. Normal clients use a per-tab session,
  while the four-player harness stores one namespaced `sessionStorage` entry
  per client so same-tab players do not overwrite one another. Its four-up
  layout targets PC, not phones.
- **2026-12 — explicit Exit releases a seat; disconnect Leave does not.** The
  typed-confirmation Exit action removes that player and frees the seat. If the
  host exits, host identity moves to the first remaining connected player (or
  first occupied seat if all others are disconnected); if the room is empty, it
  is deleted. A vacant seat in an active match can be filled by another human.
  Ordinary disconnect/reconnect continues to hold a seat.
- **2026-12 — join throttling trusts only the local reverse proxy.** Caddy
  overwrites `X-Forwarded-For` with the observed client address; the server
  reads that header only when the TCP peer is loopback. Direct clients cannot
  choose their own rate-limit identity through a forwarded header.
- **2026-12 — a seat token transfers socket authority.** Joining or reconnecting
  with a seat's token revokes the prior socket mapping, so an old tab cannot
  continue acting for that seat or mark the replacement disconnected.
- **2026-12 — rematches require four occupied, connected seats.** Match-over
  has no ready-up UI, so rematch eligibility checks presence and connectivity
  rather than requiring a second ready round.
- **2026-12 — offline Exit preserves the session token.** Exit controls stay
  disabled until the socket reconnects, preventing a local token clear when the
  server cannot release the seat.
- **2026-12 — CI and deploy gate browser flows.** Both GitHub workflows install
  Playwright Chromium and run E2E tests before a deployment can proceed.
