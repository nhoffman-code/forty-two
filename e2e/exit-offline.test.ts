import { test, expect, type Page } from '@playwright/test';
import { playOutHand, runBidding, setupGame, joinPage } from './helpers.js';

const NAMES = ['Ann', 'Bob', 'Cid', 'Dee'];
const OFFLINE_EXIT_MESSAGE = 'Reconnect to exit safely. Your seat token will be kept until then.';

async function storedToken(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const stored = localStorage.getItem('forty-two.session');
    if (stored === null) return null;
    const session: unknown = JSON.parse(stored);
    return typeof session === 'object' && session !== null && 'token' in session
      ? String(session.token)
      : null;
  });
}

test('regular Exit stays disabled offline and preserves the seat token', async ({ browser }) => {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await joinPage(page, 'Offline Exit');
    const token = await storedToken(page);
    expect(token).not.toBeNull();

    await context.setOffline(true);
    await page.evaluate(() => window.__t42?.disconnect());

    const exitButton = page.getByRole('button', { name: 'Exit game' });
    await expect(exitButton).toBeDisabled();
    await expect(page.getByText(OFFLINE_EXIT_MESSAGE)).toBeVisible();
    expect(await storedToken(page)).toBe(token);
  } finally {
    await context.close();
  }
});

test('match-over Exit stays disabled offline and preserves the seat token', async ({ browser }) => {
  const contexts = await Promise.all(NAMES.map(() => browser.newContext()));
  try {
    const pages = await Promise.all(contexts.map((context) => context.newPage()));
    await setupGame(pages, NAMES);

    // The highest opening bid guarantees that each completed hand awards two
    // marks to one team, so a match must finish within thirteen hands.
    for (let hand = 0; hand < 13; hand++) {
      await runBidding(pages, (_seat, view) => {
        if (view.contract !== null) return null;
        const acted = view.bids.filter((bid) => bid !== null).length;
        return acted === 0 ? { value: 84 } : null;
      });
      await playOutHand(pages);
      if (await pages[0]!.locator('.overlay-match').isVisible()) break;
    }

    await expect(pages[0]!.locator('.overlay-match')).toBeVisible();
    const token = await storedToken(pages[0]!);
    expect(token).not.toBeNull();

    await contexts[0]!.setOffline(true);
    await pages[0]!.evaluate(() => window.__t42?.disconnect());

    const exitButton = pages[0]!.getByRole('button', { name: 'Exit game' });
    await expect(exitButton).toBeDisabled();
    await expect(pages[0]!.getByText(OFFLINE_EXIT_MESSAGE)).toBeVisible();
    expect(await storedToken(pages[0]!)).toBe(token);
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});
