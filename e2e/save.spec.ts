// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

// Runs in Chromium and, locally, in Firefox (see playwright.config.ts): the game has to keep itself in both.

import { expect, type Page, test } from '@playwright/test';
import { open, press, reload, running, START, start, stopLoop } from './support';

const KEY = 'helgas-katzenspiel/save';
const saved = (page: Page) => page.evaluate((key) => localStorage.getItem(key) ?? '', KEY);

/** A fresh game with the first cat renamed and some coins, so a kept game is easy to tell apart. */
async function playFresh(page: Page): Promise<void> {
  await start(page, 'Los geht’s!');
  await page.evaluate(() => {
    const { game } = window.__katzen.app;
    game.cats[0].name = 'Wolke';
    game.earn(7);
  });
}

test('the game keeps itself without pressing S and goes on after a reload', async ({ page }) => {
  const errors = await open(page);
  await playFresh(page);
  // The regular autosave writes it on its own every 15 seconds, well before anyone leaves the page.
  await page.clock.fastForward(14_900);
  expect(await saved(page)).toBe('');
  await page.clock.fastForward(100);
  expect(await saved(page)).toContain('Wolke');
  await page.evaluate(() => {
    window.__katzen.app.game.cats[0].name = 'Sternchen';
  });
  // Hiding the tab (another tab, a closed laptop) saves right away, without waiting for the next round.
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await saved(page)).toContain('Sternchen');
  await page.evaluate(() => {
    window.__katzen.app.game.cats[0].name = 'Mondschein';
  });
  // Leaving the page saves the very latest state too.
  await reload(page);
  await page.getByRole('button', { name: 'Weiterspielen' }).click();
  const state = await page.evaluate(() => {
    const { game } = window.__katzen.app;
    return { cat: game.cats[0].name, money: game.money };
  });
  expect(state).toEqual({ cat: 'Mondschein', money: 7 });
  expect(errors).toEqual([]);
});

test('"Neues Spiel" in the game starts over and does not bring the old game back', async ({ page }) => {
  const errors = await open(page);
  await playFresh(page);
  await press(page, 'KeyS');
  await expect(page.locator('.toast.show')).toContainText('Gespeichert');

  // Saying no keeps everything.
  page.once('dialog', (d) => void d.dismiss());
  await page.getByRole('button', { name: 'Neues Spiel' }).click();
  expect(await page.evaluate(() => window.__katzen.app.game.cats[0].name)).toBe('Wolke');

  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Neues Spiel' }).click();
  // The page reloads and builds the whole scene again, which takes a while with software WebGL on CI.
  await expect(page.getByRole('button', { name: 'Los geht’s!' })).toBeVisible({ timeout: START });
  const state = await page.evaluate((key) => {
    const { game } = window.__katzen.app;
    return { saved: localStorage.getItem(key), names: game.cats.map((c) => c.name), money: game.money };
  }, KEY);
  expect(state.saved).toBeNull();
  expect(state.names).not.toContain('Wolke');
  expect(state.money).toBe(0);
  expect(errors).toEqual([]);
});

test('the title screen New Game button works with Enter', async ({ page }) => {
  const errors = await open(page);
  await playFresh(page);
  await page.keyboard.press('KeyS');
  await reload(page);

  const fresh = page.getByRole('button', { name: 'Neues Spiel' });
  await fresh.focus();
  page.once('dialog', (d) => void d.accept());
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Los geht’s!' })).toBeVisible({ timeout: START });
  expect(await page.evaluate(() => window.__katzen.app.game.cats[0].name)).not.toBe('Wolke');
  expect(errors).toEqual([]);
});

test('a second tab waits until the first game closes, then loads its latest save', async ({ page, context }) => {
  // Both tabs build a 3D scene before the second one waits. That is too much for the small GitHub
  // runner (minutes of software WebGL), so this test runs only locally (see AGENTS.md).
  test.skip(Boolean(process.env.CI), 'two 3D scenes are too heavy for the CI runner');
  const errors = await open(page);
  await playFresh(page);
  await press(page, 'KeyS');
  await expect(page.locator('.toast.show')).toContainText('Gespeichert');
  // A second tab may inspect the title, but cannot start or erase the active game. The first one stands
  // still meanwhile, so the two scenes do not compete for the computer and no autosave comes in between.
  const other = await context.newPage();
  const otherErrors = await open(other, { loop: true });
  expect(await other.evaluate(() => window.__katzen.app.game.cats[0].name)).toBe('Wolke');
  await page.evaluate(() => {
    window.__katzen.app.game.cats[0].name = 'Noch nicht gespeichert';
  });
  other.once('dialog', (d) => void d.accept());
  await other.getByRole('button', { name: 'Neues Spiel beginnen' }).click();
  await expect(other.getByText('Das Spiel ist schon in einem anderen Fenster geöffnet.', { exact: false })).toBeVisible();
  await expect(page.locator('#ui')).not.toHaveClass(/on-title/);
  expect(await saved(other)).toContain('Wolke');
  expect(await saved(other)).not.toContain('Noch nicht gespeichert');

  // The waiting tab stops rendering and repeated attempts do not take the lock.
  const oldFrame = await other.evaluate(() => window.__katzen.app.engine.frameId);
  await other.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve();
          });
        });
      }),
  );
  expect(await other.evaluate(() => window.__katzen.app.engine.frameId)).toBe(oldFrame);
  await other.getByRole('button', { name: 'Noch mal versuchen' }).click();
  await expect(other.getByText('Das Spiel ist schon in einem anderen Fenster geöffnet.', { exact: false })).toBeVisible();
  expect(await other.evaluate(() => window.__katzen.app.engine.frameId)).toBe(oldFrame);

  // Closing the owner saves its newest state before the waiting tab retries.
  await page.evaluate(() => {
    window.__katzen.app.game.cats[0].name = 'Sternchen';
  });
  await page.close();
  const reloaded = other.waitForEvent('load');
  await other.getByRole('button', { name: 'Noch mal versuchen' }).click();
  await reloaded;
  await running(other);
  await stopLoop(other);
  await expect(other.locator('#ui')).not.toHaveClass(/on-title/);
  expect(await other.evaluate(() => window.__katzen.app.game.cats[0].name)).toBe('Sternchen');
  expect(await saved(other)).toContain('Sternchen');
  expect([...errors, ...otherErrors]).toEqual([]);
});
