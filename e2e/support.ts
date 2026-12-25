// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { expect, type Page } from '@playwright/test';
import type { App } from '../src/app';
import type { Place } from '../src/core/world';

declare global {
  interface Window {
    __katzen: { app: App; start: () => void };
    /** The browser's own frame functions, see holdClock. */
    __frames?: Pick<Window, 'cancelAnimationFrame' | 'requestAnimationFrame'>;
  }
}

/**
 * The time one start of the game may take. Building the scene and drawing the first pictures took more than
 * 60 s on a busy computer without a graphics card. The limit only decides how long a broken game may hang.
 */
export const START = 120_000;

/** What the browser reported, only to explain a game that did not start. */
const logs = new WeakMap<Page, string[]>();

/**
 * Open the game and wait until it has drawn its first frames. Returns the list of page errors, which a
 * test expects to stay empty.
 *
 * Software WebGL draws a few frames per second, on a busy computer less than one. So that no test depends
 * on that, the clock of the page stands still (no autosave, no message that disappears) and the game only
 * moves on with `play`. With `loop` it still draws all the time, and with `own` it also has a running
 * clock: then it runs by itself, as it does for a player.
 */
export async function open(page: Page, { loop = false, own = false } = {}): Promise<string[]> {
  const errors: string[] = [];
  const log: string[] = [];
  logs.set(page, log);
  page.on('pageerror', (e) => {
    errors.push(e.message);
    log.push(e.message);
  });
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') log.push(m.text());
  });
  if (!own) await holdClock(page);
  await page.goto('/');
  await running(page);
  if (!own && !loop) await stopLoop(page);
  return errors;
}

/** The clock belongs to all tabs of a test, so the first one holds it for the others too. */
const held = new WeakSet();

async function holdClock(page: Page): Promise<void> {
  const context = page.context();
  if (held.has(context)) return;
  held.add(context);
  // Playwright's clock also stops requestAnimationFrame. The game has to go on drawing, so the browser's
  // own functions are put back; these scripts run in this order on every page load.
  await context.addInitScript(() => {
    window.__frames = { requestAnimationFrame: requestAnimationFrame.bind(window), cancelAnimationFrame: cancelAnimationFrame.bind(window) };
  });
  // The clock can only be stopped ahead of the time it shows: an hour, so that no machine is too slow.
  await context.clock.install({ time: '2026-01-01T11:00:00Z' });
  await context.clock.pauseAt('2026-01-01T12:00:00Z');
  await context.addInitScript(() => {
    Object.assign(window, window.__frames);
  });
}

/** Wait until the game runs; the hook is only there once the scene exists, so ask for it first. */
export async function running(page: Page): Promise<void> {
  try {
    // A game without WebGL never starts, so give up before the test timeout does.
    await page.waitForFunction(() => Reflect.has(window, '__katzen') && window.__katzen.app.engine.frameId > 5, undefined, { timeout: START });
  } catch (e) {
    // Without this a missing WebGL only shows up as "__katzen is undefined".
    throw new Error(`the game did not start: ${String(e)}\nbrowser said: ${(logs.get(page) ?? []).join(' | ') || 'nothing'}`, { cause: e });
  }
}

/** From now on the game only moves on with `play`. */
export async function stopLoop(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.__katzen.app.engine.stopRenderLoop();
  });
}

export async function reload(page: Page): Promise<void> {
  await page.reload();
  await running(page);
  await stopLoop(page);
}

/** Go from the title screen into the game. */
export async function start(page: Page, button: string): Promise<void> {
  await page.getByRole('button', { name: button }).click();
  await expect(page.locator('.title-screen')).toHaveCount(0);
}

/** Let the game go on for some seconds of its own time and draw every frame; without a number, for one frame. */
export async function play(page: Page, seconds = 1 / 60): Promise<void> {
  await page.evaluate((time) => {
    const { app } = window.__katzen;
    for (let left = time; left > 1e-6; left -= 1 / 20) app.frame(Math.min(left, 1 / 20));
  }, seconds);
}

/** Press a key and let the game react to it. */
export async function press(page: Page, key: string): Promise<void> {
  await page.keyboard.press(key);
  await play(page);
}

/** Hold a key until the girl has walked into another place. */
export async function walkInto(page: Page, key: string, place: Place): Promise<void> {
  await page.keyboard.down(key);
  const there = await page.evaluate((goal) => {
    const { app } = window.__katzen;
    // A door is a few steps away; three seconds are plenty.
    for (let frame = 0; frame < 60 && app.game.girl.place !== goal; frame++) app.frame(1 / 20);
    return app.game.girl.place;
  }, place);
  await page.keyboard.up(key);
  expect(there).toBe(place);
}
