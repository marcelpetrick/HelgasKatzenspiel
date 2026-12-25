// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

// In its own file, so on its own page: a game started by another test would autosave over this one.
import { expect, it, vi } from 'vitest';
import { App } from '../../src/app';
import { Game } from '../../src/core/game';
import { clearSave, loadGame, saveGame } from '../../src/ui/save';
import { TEXT } from '../../src/ui/text';
import { eventually, START } from './patience';

vi.setConfig({ testTimeout: START });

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
    await eventually(() => {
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
