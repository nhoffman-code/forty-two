/** E2E helpers: drive the four pages through the UI via the __t42 test hook. */
import { type Page } from '@playwright/test';
import type { PlayerView, Seat } from '@forty-two/core';

export async function getState(page: Page): Promise<PlayerView | null> {
  return page.evaluate(() => window.__t42?.state() ?? null);
}

export async function send(page: Page, msg: unknown): Promise<void> {
  await page.evaluate((m) => window.__t42?.send(m), msg);
}

export async function joinPage(
  page: Page,
  name: string,
  roomCode?: string,
  token?: string,
): Promise<void> {
  // Each page starts with a clean session so it does not resume another
  // page's seat from the shared context localStorage.
  await page.addInitScript(() => localStorage.clear());
  await page.goto('/');
  await page.fill('input.join-name', name);
  if (roomCode) await page.fill('input.join-code', roomCode);
  if (token !== undefined) {
    await page.evaluate(
      ({ n, c, t }) => window.__t42?.send({ type: 'join', name: n, roomCode: c, token: t }),
      { n: name, c: roomCode, t: token },
    );
  } else {
    await page.click('button.btn-join');
  }
  await page.waitForFunction(() => window.__t42?.joined() != null);
}

/** Create a room and seat all four players; returns the room code. */
export async function setupGame(pages: Page[], names: string[]): Promise<string> {
  await joinPage(pages[0]!, names[0]!);
  const code = (await pages[0]!.evaluate(() => window.__t42?.joined()))!.roomCode;
  for (let i = 1; i < 4; i++) await joinPage(pages[i]!, names[i]!, code);
  // Non-host players ready up.
  for (let i = 1; i < 4; i++) await pages[i]!.click('button.btn-ready');
  // Host waits until everyone is ready, then starts.
  await pages[0]!.waitForFunction(() => {
    const v = window.__t42?.state();
    return (
      v !== undefined && v.names.every((n, s) => n.length === 0 || s === v.hostSeat || v.ready[s])
    );
  });
  await pages[0]!.click('button.btn-start');
  await pages[0]!.waitForFunction(() => window.__t42?.state()?.inHand === true);
  return code;
}

/**
 * Run the bidding round. `actionFor(seat, view)` returns the bid value, a
 * Nello value, or null to pass. Each page acts on its own turn.
 */
export async function runBidding(
  pages: Page[],
  actionFor: (seat: Seat, view: PlayerView) => { value: number; nello?: boolean } | null,
): Promise<void> {
  const startHand = (await getState(pages[0]!))?.handNumber ?? 1;
  await Promise.all(
    pages.map(async (page) => {
      for (let guard = 0; guard < 20; guard++) {
        const v = await getState(page);
        if (v === null) break;
        // Stop once the starting hand resolves: a thrown-in hand auto-deals
        // the next one (back to `bidding`), so also break on a hand-number
        // change — otherwise pages would keep passing through later hands.
        if (v.handNumber !== startHand || v.phase !== 'bidding') break;
        if (v.bidTurn === v.seat) {
          const action = actionFor(v.seat, v);
          if (action === null) await send(page, { type: 'pass' });
          else
            await send(page, {
              type: 'bid',
              value: action.value,
              ...(action.nello ? { nello: true } : {}),
            });
        }
        await page.waitForTimeout(40);
      }
    }),
  );
  // Wait for the bidding round to resolve: the hand moves to play/Nello, or
  // (thrown in) the next hand is auto-dealt and the hand number advances.
  await pages[0]!.waitForFunction((start) => {
    const v = window.__t42?.state();
    return v !== undefined && (v.phase !== 'bidding' || v.handNumber !== start);
  }, startHand);
}

/**
 * Play out the current hand: every seat plays its first legal tile on its
 * turn until the hand is over. Handles the declarer's trump call.
 *
 * All pages are first synchronized on the `playing` phase so no page acts on
 * a stale view (e.g. still in `nello-doubles`) and bails out prematurely.
 */
export async function playOutHand(pages: Page[], trump: number = 6): Promise<void> {
  // Wait until every page sees the hand in progress (or already over).
  await Promise.all(
    pages.map((page) =>
      page.waitForFunction(() => {
        const v = window.__t42?.state();
        return v !== undefined && (v.phase === 'playing' || v.phase === 'hand-over');
      }),
    ),
  );
  await Promise.all(
    pages.map(async (page) => {
      for (let guard = 0; guard < 100; guard++) {
        const played = await page.evaluate((t) => {
          const v = window.__t42!.state()!;
          if (v.phase !== 'playing') return true;
          if (v.turn !== v.seat) return false;
          const tile = v.legalTiles[0];
          if (tile === undefined) return true;
          window.__t42!.send({
            type: 'playTile',
            tile: { a: tile.a, b: tile.b },
            ...(v.mustCallTrump ? { trumpCall: t } : {}),
          });
          return false;
        }, trump);
        if (played) break;
        await page.waitForTimeout(30);
      }
    }),
  );
}

/** Wait until the host page sees a given hand number. */
export async function waitHandNumber(page: Page, handNumber: number): Promise<void> {
  await page.waitForFunction((n) => window.__t42?.state()?.handNumber === n, handNumber);
}
