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
  abandoned hand).
- `deploy/` — Caddyfile, systemd unit, deploy script for the VPS.

## Run / test / lint commands

```bash
npm install            # install all workspaces
npm run dev            # server on :3001 + Vite dev server with proxy
npm run build          # build core, server, web
npm run typecheck      # tsc --noEmit in every workspace
npm run lint           # eslint
npm run format         # prettier --write
npm test               # vitest (core rules tests, server tests, soak)
npm run test:e2e       # playwright (starts its own server on :3101)
npm run ci             # typecheck + lint + test (what CI runs)
```

Single test file: `npx vitest run core/test/bidding.test.ts`.
Single test by name: `npx vitest run -t "§5"`.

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
