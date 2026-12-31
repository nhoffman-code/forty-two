/**
 * Playwright E2E (§ QA): a full hand with bids, a Nello hand, an all-pass
 * hand, a disconnect mid-trick, and an abandoned hand — all driven through
 * the real UI via the __t42 test hook.
 */
import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import {
  setupGame,
  runBidding,
  playOutHand,
  getState,
  waitHandNumber,
  joinPage,
} from './helpers.js';

const NAMES = ['Ann', 'Bob', 'Cid', 'Dee'];

async function fourPages(context: BrowserContext): Promise<Page[]> {
  const pages: Page[] = [];
  for (let i = 0; i < 4; i++) pages.push(await context.newPage());
  return pages;
}

test('a full hand with bids plays through to the next deal', async ({ browser }) => {
  const context = await browser.newContext();
  const pages = await fourPages(context);
  await setupGame(pages, NAMES);

  // First bidder bids 33; everyone else passes.
  await runBidding(pages, (seat, view) => {
    const contract = view.contract;
    if (contract !== null) return null; // already decided
    // The first seat to act bids; we detect it by who has not bid yet.
    const acted = view.bids.filter((b) => b !== null).length;
    return acted === 0 ? { value: 33 } : null;
  });

  const hostView = await getState(pages[0]!);
  expect(hostView?.declarer).not.toBeNull();
  expect(hostView?.phase).toBe('playing');

  await playOutHand(pages, 6);
  // The hand completed and the next was auto-dealt.
  await waitHandNumber(pages[0]!, 2);
  const after = await getState(pages[0]!);
  expect(after?.handNumber).toBe(2);
  expect(after?.matchMarks.us + after?.matchMarks.them).toBeGreaterThanOrEqual(0);
  await context.close();
});

test('the declarer chooses trumps and leads in one action flow', async ({ browser }) => {
  const context = await browser.newContext();
  const pages = await fourPages(context);
  await setupGame(pages, NAMES);

  await runBidding(pages, (_seat, view) => {
    if (view.contract !== null) return null;
    const acted = view.bids.filter((b) => b !== null).length;
    return acted === 0 ? { value: 33 } : null;
  });

  const declarerSeat = (await getState(pages[0]!))?.declarer;
  expect(declarerSeat).not.toBeNull();
  const declarerPage = pages[declarerSeat!]!;
  const beforeLead = await getState(declarerPage);
  expect(beforeLead?.mustCallTrump).toBe(true);
  await expect(declarerPage.locator('.hand .domino-legal')).toHaveCount(0);

  await declarerPage.locator('.trump-btn[aria-label="6s trump"]').click();
  await expect(declarerPage.locator('.trump-btn[aria-label="6s trump"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  const leadTile = beforeLead?.legalTiles[0];
  expect(leadTile).toBeDefined();
  await declarerPage.getByRole('button', { name: `domino ${leadTile!.a}-${leadTile!.b}` }).click();
  await pages[0]!.waitForFunction(() => window.__t42?.state()?.currentTrick.length === 1);

  const afterLead = await getState(pages[0]!);
  expect(afterLead?.trumpCall).toBe(6);
  expect(afterLead?.currentTrick[0]?.tile).toEqual(leadTile);
  await context.close();
});

test('a Nello hand runs with the doubles-mode choice', async ({ browser }) => {
  const context = await browser.newContext();
  const pages = await fourPages(context);
  await setupGame(pages, NAMES);

  // First bidder calls Nello at 42; everyone else passes.
  await runBidding(pages, (_seat, view) => {
    if (view.contract !== null) return null;
    const acted = view.bids.filter((b) => b !== null).length;
    return acted === 0 ? { value: 42, nello: true } : null;
  });

  // The declarer picks the doubles mode.
  const declarerSeat = (await getState(pages[0]!))?.declarer;
  expect(declarerSeat).not.toBeNull();
  const declarerPage = pages[declarerSeat!];
  await declarerPage.waitForSelector('.nello-panel');
  await declarerPage.click('.nello-panel button:first-of-type');

  // Wait for the broadcast to move every page into play before asserting.
  await pages[0]!.waitForFunction(() => window.__t42?.state()?.phase === 'playing');
  const view = await getState(pages[0]!);
  expect(view?.phase).toBe('playing');
  expect(view?.doublesMode).toBe('high');

  await playOutHand(pages, 6);
  await waitHandNumber(pages[0]!, 2);
  const after = await getState(pages[0]!);
  expect(after?.handNumber).toBe(2);
  await context.close();
});

test('an all-pass hand is thrown in and the deal passes', async ({ browser }) => {
  const context = await browser.newContext();
  const pages = await fourPages(context);
  await setupGame(pages, NAMES);

  const dealerBefore = (await getState(pages[0]!))?.dealer;

  // Everyone passes.
  await runBidding(pages, () => null);

  // Thrown in: the next hand is dealt and the deal moved clockwise.
  await waitHandNumber(pages[0]!, 2);
  const after = await getState(pages[0]!);
  expect(after?.handNumber).toBe(2);
  expect(after?.dealer).toBe(((dealerBefore ?? 0) + 1) % 4);
  // No marks were scored.
  expect(after?.matchMarks).toEqual({ us: 0, them: 0 });
  await context.close();
});

test('a disconnect mid-trick pauses and resumes the hand', async ({ browser }) => {
  const context = await browser.newContext();
  const pages = await fourPages(context);
  const code = await setupGame(pages, NAMES);

  await runBidding(pages, (_seat, view) => {
    if (view.contract !== null) return null;
    const acted = view.bids.filter((b) => b !== null).length;
    return acted === 0 ? { value: 32 } : null;
  });

  // Lead one tile so a trick is in progress, then disconnect seat 2.
  await pages[0]!.waitForFunction(() => window.__t42?.state()?.phase === 'playing');
  const turnSeat = (await getState(pages[0]!))?.turn;
  await pages[turnSeat!]!.evaluate(() => {
    const v = window.__t42!.state()!;
    const tile = v.legalTiles[0]!;
    window.__t42!.send({
      type: 'playTile',
      tile: { a: tile.a, b: tile.b },
      ...(v.mustCallTrump ? { trumpCall: 6 } : {}),
    });
  });
  await pages[0]!.waitForFunction(() => (window.__t42?.state()?.currentTrick.length ?? 0) >= 1);

  const handNumber = (await getState(pages[0]!))?.handNumber;
  // Seat 2 disconnects (close the page); the seat is held. Read its token
  // from the page's own session (localStorage is shared across the context,
  // so the last join would otherwise overwrite it).
  const token = await pages[2]!.evaluate(() => window.__t42?.token() ?? null);
  await pages[2]!.close();
  await pages[0]!.waitForFunction(() => (window.__t42?.state()?.connected[2] ?? true) === false);

  // A new page resumes seat 2 with its token.
  const resumed = await context.newPage();
  await joinPage(resumed, 'Cid', code, token ?? undefined);
  await pages[0]!.waitForFunction(() => (window.__t42?.state()?.connected[2] ?? false) === true);

  // The hand is intact and play continues.
  const after = await getState(pages[0]!);
  expect(after?.handNumber).toBe(handNumber);
  expect(after?.currentTrick.length).toBeGreaterThanOrEqual(1);
  await context.close();
});

test('the host can abandon a hand after a disconnect', async ({ browser }) => {
  const context = await browser.newContext();
  const pages = await fourPages(context);
  await setupGame(pages, NAMES);

  await runBidding(pages, (_seat, view) => {
    if (view.contract !== null) return null;
    const acted = view.bids.filter((b) => b !== null).length;
    return acted === 0 ? { value: 34 } : null;
  });

  await pages[0]!.waitForFunction(() => window.__t42?.state()?.phase === 'playing');
  const turnSeat = (await getState(pages[0]!))?.turn;
  await pages[turnSeat!]!.evaluate(() => {
    const v = window.__t42!.state()!;
    const tile = v.legalTiles[0]!;
    window.__t42!.send({
      type: 'playTile',
      tile: { a: tile.a, b: tile.b },
      ...(v.mustCallTrump ? { trumpCall: 6 } : {}),
    });
  });

  // Seat 3 disconnects; the host sees the abandon prompt.
  await pages[3]!.close();
  await pages[0]!.waitForSelector('.banner-warn');
  const handNumber = (await getState(pages[0]!))?.handNumber;

  await pages[0]!.click('.banner-warn button');
  // The deal passed and nothing was scored.
  await waitHandNumber(pages[0]!, (handNumber ?? 1) + 1);
  const after = await getState(pages[0]!);
  expect(after?.matchMarks).toEqual({ us: 0, them: 0 });
  await context.close();
});

test('a localStorage Dev Mode flag alone cannot open the harness', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.addInitScript(() => localStorage.setItem('forty-two.dev-mode', 'true'));
  await page.goto('/?devTable=1');

  await expect(page.locator('.dev-client')).toHaveCount(0);
  await expect(page.locator('button.btn-devmode')).toBeVisible();
  await page.waitForFunction(() => localStorage.getItem('forty-two.dev-mode') === null);
  const status = await page.evaluate(
    async () => (await fetch('/api/dev-mode/status', { credentials: 'same-origin' })).status,
  );
  expect(status).toBe(401);
  await context.close();
});

test('Dev Mode isolates four player sessions across browser tabs', async ({ browser }) => {
  const context = await browser.newContext();
  const pages = await fourPages(context);
  const host = pages[0]!;
  await host.goto('/');
  await host.click('button.btn-devmode');
  const devDialog = host.locator('dialog');
  await devDialog.locator('#dev-mode-password').fill('wrong');
  await devDialog.getByRole('button', { name: 'Enter Dev Mode' }).click();
  await expect(devDialog.getByRole('alert')).toHaveText('That password is incorrect.');
  await devDialog.locator('#dev-mode-password').fill('DevMode123');
  await devDialog.getByRole('button', { name: 'Enter Dev Mode' }).click();
  await host.waitForSelector('.dev-mode-note');

  const roomCode: string[] = [];
  const tokens: string[] = [];
  for (const [index, page] of pages.entries()) {
    if (index > 0) await page.goto('/');
    await page.locator('input.join-name').fill(NAMES[index]!);
    if (index > 0) await page.locator('input.join-code').fill(roomCode[0]!);
    await page.getByRole('button', { name: index === 0 ? 'Create game' : 'Join game' }).click();
    await page.waitForFunction(() => window.__t42?.joined() !== null);
    const joined = await page.evaluate(() => window.__t42?.joined() ?? null);
    const token = await page.evaluate(() => window.__t42?.token() ?? null);
    expect(joined).not.toBeNull();
    expect(token).not.toBeNull();
    if (index === 0) roomCode.push(joined!.roomCode);
    tokens.push(token!);
    expect(await page.evaluate(() => localStorage.getItem('forty-two.session'))).toBeNull();
    expect(await page.evaluate(() => sessionStorage.getItem('forty-two.session'))).not.toBeNull();
  }
  expect(new Set(tokens).size).toBe(4);
  await context.close();
});

test('Dev Mode table runs four independent clients on one page', async ({ browser }) => {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.goto('/');
    await page.click('button.btn-devmode');
    const devDialog = page.locator('dialog');
    await devDialog.locator('#dev-mode-password').fill('DevMode123');
    await devDialog.getByRole('button', { name: 'Enter Dev Mode' }).click();
    await page.waitForSelector('.dev-mode-note');

    await page.locator('.btn-dev-table').click();
    await expect(page).toHaveURL(/[?]devTable=1$/);

    const clients = ['0', '1', '2', '3'] as const;
    const names = ['Dev Player 1', 'Dev Player 2', 'Dev Player 3', 'Dev Player 4'];
    const panelBySeat = (seat: (typeof clients)[number]) =>
      page.locator(`.dev-client[data-seat="${seat}"]`);
    for (const seat of clients) {
      const panel = panelBySeat(seat);
      await expect(panel).toBeVisible();
      await expect(panel.locator('.lobby')).toBeVisible();
    }

    type ClientHook = {
      state: () => { inHand: boolean; names: readonly string[]; ready: readonly boolean[] } | null;
      token: () => string | null;
      send: (message: { type: 'ready'; ready: boolean } | { type: 'start' }) => void;
    };
    const getClientData = () =>
      page.evaluate(() => {
        const hooks = (window as Window & { __t42Clients?: Record<string, ClientHook> })
          .__t42Clients;
        return Object.fromEntries(
          ['0', '1', '2', '3'].map((seat) => [
            seat,
            {
              token: hooks?.[seat]?.token() ?? null,
              state: hooks?.[seat]?.state() ?? null,
            },
          ]),
        );
      });

    await page.waitForFunction(() => {
      const hooks = (window as Window & { __t42Clients?: Record<string, ClientHook> }).__t42Clients;
      return ['0', '1', '2', '3'].every(
        (seat) => hooks?.[seat]?.token() != null && hooks[seat]?.state() !== null,
      );
    });
    const clientData = await getClientData();
    const tokens = clients.map((seat) => {
      const token = clientData[seat]?.token;
      expect(token).not.toBeNull();
      return token!;
    });
    expect(new Set(tokens).size).toBe(4);
    expect(clientData['0']?.state?.names).toEqual(names);
    for (const seat of clients) {
      expect(clientData[seat]?.state?.names).toEqual(names);
    }

    const storedSessions = await page.evaluate(() => ({
      regular: sessionStorage.getItem('forty-two.session'),
      perClient: ['0', '1', '2', '3'].map((seat) =>
        sessionStorage.getItem(`forty-two.session.dev-${seat}`),
      ),
      local: localStorage.getItem('forty-two.session'),
    }));
    expect(storedSessions.regular).toBeNull();
    expect(storedSessions.local).toBeNull();
    storedSessions.perClient.forEach((session, index) => {
      expect(session).not.toBeNull();
      expect(session).toContain(tokens[index]!);
    });

    for (const seat of ['1', '2', '3'] as const) {
      await page.evaluate((clientSeat) => {
        const hooks = (window as Window & { __t42Clients?: Record<string, ClientHook> })
          .__t42Clients;
        hooks?.[clientSeat]?.send({ type: 'ready', ready: true });
      }, seat);
    }
    await page.waitForFunction(() => {
      const hooks = (window as Window & { __t42Clients?: Record<string, ClientHook> }).__t42Clients;
      return hooks?.['0']?.state()?.ready.every((ready, seat) => seat === 0 || ready) === true;
    });
    await page.evaluate(() => {
      const hooks = (window as Window & { __t42Clients?: Record<string, ClientHook> }).__t42Clients;
      hooks?.['0']?.send({ type: 'start' });
    });
    await page.waitForFunction(() => {
      const hooks = (window as Window & { __t42Clients?: Record<string, ClientHook> }).__t42Clients;
      return ['0', '1', '2', '3'].every((seat) => hooks?.[seat]?.state()?.inHand === true);
    });

    await page.getByRole('button', { name: 'Back to join screen' }).click();
    await page.getByRole('button', { name: 'Disable Dev Mode' }).click();
    await page.waitForFunction(() => localStorage.getItem('forty-two.dev-mode') === null);
    const remainingSessions = await page.evaluate(() =>
      ['0', '1', '2', '3'].map((seat) => sessionStorage.getItem(`forty-two.session.dev-${seat}`)),
    );
    expect(remainingSessions).toEqual([null, null, null, null]);
  } finally {
    await context.close();
  }
});

test('exiting requires typed confirmation and frees the seat', async ({ browser }) => {
  const context = await browser.newContext();
  const exitPage = await context.newPage();
  await joinPage(exitPage, 'Exit Tester');

  await exitPage.click('button.btn-exit');
  const dialog = exitPage.getByRole('dialog', { name: 'Exit this game?' });
  await expect(dialog).toBeVisible();
  const confirmButton = dialog.getByRole('button', { name: 'Exit game' });
  await expect(confirmButton).toBeDisabled();
  await dialog.getByRole('button', { name: 'Stay in game' }).click();
  expect(await exitPage.evaluate(() => window.__t42?.joined() ?? null)).not.toBeNull();

  await exitPage.click('button.btn-exit');
  await dialog.locator('#exit-game-confirmation').fill('exit');
  await expect(confirmButton).toBeEnabled();
  await confirmButton.click();
  await exitPage.waitForFunction(() => window.__t42?.joined() === null);
  expect(await exitPage.evaluate(() => window.__t42?.state() ?? null)).toBeNull();
  expect(await exitPage.evaluate(() => localStorage.getItem('forty-two.session'))).toBeNull();
  await context.close();
});
