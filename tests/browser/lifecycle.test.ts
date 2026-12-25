// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { afterEach, expect, it, vi } from 'vitest';
import type { App } from '../../src/app';
import { Game } from '../../src/core/game';
import { clearSave, hasSave, saveGame } from '../../src/ui/save';
import { TEXT } from '../../src/ui/text';
import { eventually, START } from './patience';

// No test starts it more than three times.
vi.setConfig({ testTimeout: 3 * START });

let frame: HTMLIFrameElement | undefined;

afterEach(async () => {
  frame?.remove();
  frame = undefined;
  clearSave();
  await navigator.locks.request('helgas-katzenspiel/playing', () => undefined);
});

async function currentApp(previous?: App): Promise<App> {
  return eventually(() => {
    const player: { __katzen?: { app: App } } | null | undefined = frame?.contentWindow;
    const app = player?.__katzen?.app;
    const error = frame?.contentDocument?.documentElement.dataset.bootstrapError;
    expect(app !== undefined && app !== previous, error ?? 'The embedded game did not finish starting').toBe(true);
    // These tests are about starting, not drawing, which would slow down loading the page again.
    app!.engine.stopRenderLoop();
    return app!;
  });
}

async function startFrame(): Promise<App> {
  frame = document.createElement('iframe');
  frame.title = TEXT.title;
  frame.src = '/tests/browser/fixtures/game.html';
  document.body.append(frame);
  return currentApp();
}

it('reloads a stale title screen with the new save, resumes play, and can reset the running game', async () => {
  const saved = new Game();
  saved.earn(7);
  expect(saveGame(saved)).toBe(true);
  const stale = await startFrame();
  expect(stale.game.money).toBe(7);
  saved.earn(5);
  expect(saveGame(saved)).toBe(true);
  frame!.contentWindow!.__katzen.start();

  const fresh = await currentApp(stale);
  const player = frame!.contentWindow!;
  await eventually(() => {
    expect(player.document.querySelector('.title-screen')).toBeNull();
  });
  expect(fresh.game.money).toBe(12);
  expect(player.sessionStorage.getItem('helgas-katzenspiel/resume-after-waiting')).toBeNull();
  await fresh.start();

  vi.spyOn(player, 'confirm').mockReturnValue(true);
  player.document.querySelector<HTMLButtonElement>('.help-reset')!.click();
  const restarted = await currentApp(fresh);
  expect(restarted.game.money).toBe(0);
  expect(hasSave()).toBe(false);
  expect(frame!.contentDocument?.querySelector('.title-screen button')?.textContent).toBe(TEXT.start);
});

it('allows Enter on the title and keeps action keys away from buttons and repeated events', async () => {
  const app = await startFrame();
  clearSave();
  const player = frame!.contentWindow!;
  const title = player.document.querySelector<HTMLButtonElement>('.title-screen button')!;
  const targetKey = (target: EventTarget, code: string, repeat = false) => {
    target.dispatchEvent(new KeyboardEvent('keydown', { code, repeat, bubbles: true }));
  };
  targetKey(title, 'Space');
  targetKey(player, 'ArrowLeft');
  expect(player.document.querySelector('.title-screen')).not.toBeNull();
  targetKey(player, 'Enter');
  await eventually(() => {
    expect(player.document.querySelector('.title-screen')).toBeNull();
  });
  targetKey(player, 'KeyK');
  expect(app.shop.isOpen).toBe(true);
  targetKey(player, 'KeyK', true);
  expect(app.shop.isOpen).toBe(true);
  targetKey(player, 'KeyK');
  expect(app.shop.isOpen).toBe(false);
  targetKey(player, 'F2');
  targetKey(player, 'Escape');
  expect(app.school.isOpen).toBe(false);
});

it('reloads a page restored from the back-forward cache before it can claim a play lock', async () => {
  const app = await startFrame();
  const player = frame!.contentWindow!;
  player.dispatchEvent(new Event('pagehide'));
  await app.start();
  expect(player.document.body.textContent).toContain(TEXT.otherTabBusy);
  player.dispatchEvent(new Event('pageshow'));
  const reloaded = await currentApp(app);
  expect(reloaded.game.money).toBe(0);
  expect(frame!.contentDocument?.querySelector('.title-screen button')?.textContent).toBe(TEXT.start);
});

it.each(['stage', 'ui'])('reports when the game page is missing %s', async (id) => {
  frame = document.createElement('iframe');
  frame.title = TEXT.title;
  frame.src = `/tests/browser/fixtures/game.html?omit=${id}`;
  document.body.append(frame);
  await eventually(() => {
    expect(frame?.contentDocument?.documentElement.dataset.bootstrapError).toContain('index.html is missing #stage or #ui');
  });
});
