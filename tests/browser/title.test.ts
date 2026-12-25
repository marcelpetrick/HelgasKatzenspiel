// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { App } from '../../src/app';
import { Game } from '../../src/core/game';
import { clearSave, loadGame, saveGame } from '../../src/ui/save';
import { TEXT } from '../../src/ui/text';

function signal(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void;
  const promise = new Promise<void>((complete) => {
    resolve = complete;
  });
  return { promise, resolve };
}

it('keeps the saved game when a reset is cancelled, then waits for another player to leave', async () => {
  const claimed = signal();
  const release = signal();
  const otherTab = navigator.locks.request('helgas-katzenspiel/playing', async () => {
    claimed.resolve();
    await release.promise;
  });
  const canvas = document.createElement('canvas');
  const panel = document.createElement('div');
  document.body.append(canvas, panel);
  clearSave();
  const saved = new Game();
  saved.earn(16);
  expect(saveGame(saved)).toBe(true);
  await claimed.promise;
  const app = new App(canvas, panel);
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  try {
    await page.getByRole('button', { name: TEXT.newGame }).click();
    expect(confirm).toHaveBeenCalledWith(TEXT.newGameConfirm);
    await expect.element(page.getByRole('button', { name: TEXT.continueGame })).toBeVisible();

    confirm.mockReturnValueOnce(true);
    await page.getByRole('button', { name: TEXT.newGame }).click();
    await expect.element(page.getByText(TEXT.otherTabBusy)).toBeVisible();
    const frame = app.engine.frameId;
    app.frame(1 / 60);
    expect(app.engine.frameId).toBe(frame);
    await app.start();
    expect(panel.querySelectorAll('.title-screen')).toHaveLength(1);

    release.resolve();
    await otherTab;
    await page.getByRole('button', { name: TEXT.tryAgain }).click();
    await vi.waitFor(() => {
      expect(panel.querySelector('.title-screen')).toBeNull();
    });
    expect(app.game.money).toBe(16);
    await page.getByRole('button', { name: TEXT.newGameButton }).click();
    expect(app.game.money).toBe(16);
    app.frame(1 / 60);
    expect(app.engine.frameId).toBeGreaterThan(frame);
  } finally {
    release.resolve();
    await otherTab;
    confirm.mockRestore();
    window.dispatchEvent(new Event('pagehide'));
    app.engine.dispose();
    canvas.remove();
    panel.remove();
    clearSave();
  }
});

it('keeps the saved game and explains the problem when the browser refuses the play lock', async () => {
  const canvas = document.createElement('canvas');
  const panel = document.createElement('div');
  document.body.append(canvas, panel);
  const saved = new Game();
  saved.earn(9);
  expect(saveGame(saved)).toBe(true);
  const request = vi.spyOn(navigator.locks, 'request').mockRejectedValue(new DOMException('Lock denied', 'SecurityError'));
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
  const app = new App(canvas, panel);
  app.engine.stopRenderLoop();
  try {
    const reset = panel.querySelector<HTMLButtonElement>('.title-new')!;
    reset.click();
    reset.click();
    expect(confirm).toHaveBeenCalledOnce();
    await vi.waitFor(() => {
      expect(panel.querySelector('.title-card p')?.textContent).toBe(TEXT.lockUnavailable);
    });
    expect(loadGame().money).toBe(9);

    await app.start();
    expect(request).toHaveBeenCalledTimes(2);
    expect(panel.querySelectorAll('.title-screen')).toHaveLength(1);
    expect(panel.querySelector('.title-card p')?.textContent).toBe(TEXT.lockUnavailable);
  } finally {
    request.mockRestore();
    confirm.mockRestore();
    window.dispatchEvent(new Event('pagehide'));
    app.engine.dispose();
    canvas.remove();
    panel.remove();
    clearSave();
  }
});
