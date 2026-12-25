// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { afterEach, expect, it, vi } from 'vitest';
import { Game } from '../../src/core/game';
import { clearSave, guardTabs, hasSave, loadGame, saveGame, saveRevision } from '../../src/ui/save';

const current = 'helgas-katzenspiel/save';
const legacy = 'helgas-katzenspiel/wardrobe';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  clearSave();
});

it('falls back to the old wardrobe when the current save is corrupt', () => {
  localStorage.setItem(current, '{');
  localStorage.setItem(legacy, JSON.stringify({ money: 17, toys: ['ball'] }));
  expect(hasSave()).toBe(true);
  expect(loadGame().wardrobe).toMatchObject({ money: 17, toys: ['ball'] });
  const revision = saveRevision();
  expect(saveGame(loadGame())).toBe(true);
  expect(saveRevision()).not.toBe(revision);
  expect(loadGame().wardrobe.money).toBe(17);
  clearSave();
  expect(hasSave()).toBe(false);
});

it('starts with an empty wardrobe when storage is denied', () => {
  const denied = () => {
    throw new DOMException('Storage denied', 'SecurityError');
  };
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(denied);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(denied);
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(denied);
  expect(hasSave()).toBe(false);
  expect(saveRevision()).toBe('');
  expect(loadGame().money).toBe(0);
  expect(saveGame(new Game())).toBe(false);
  expect(clearSave).not.toThrow();
});

it('reports when the browser has no Web Locks support', async () => {
  vi.stubGlobal('navigator', {});
  await expect(guardTabs(vi.fn()).claim(saveRevision())).resolves.toBe('unavailable');
});

it('reports when the browser rejects a lock request', async () => {
  vi.spyOn(navigator.locks, 'request').mockRejectedValueOnce(new DOMException('Lock denied', 'SecurityError'));
  await expect(guardTabs(vi.fn()).claim(saveRevision())).resolves.toBe('unavailable');
});

it('refreshes the saved revision while playing and stops accepting claims after pagehide', async () => {
  const left = vi.fn();
  const guard = guardTabs(left);
  const initial = saveRevision();
  await expect(guard.claim(initial)).resolves.toBe('fresh');
  await expect(guard.claim(initial)).resolves.toBe('fresh');
  expect(saveGame(new Game())).toBe(true);
  await expect(guard.claim(initial)).resolves.toBe('updated');
  window.dispatchEvent(new Event('pagehide'));
  expect(left).toHaveBeenCalledOnce();
  await expect(guard.claim(saveRevision())).resolves.toBe('busy');
  await navigator.locks.request('helgas-katzenspiel/playing', () => undefined);
});

it('detects an updated save when it first acquires the play lock', async () => {
  const guard = guardTabs(vi.fn());
  const initial = saveRevision();
  expect(saveGame(new Game())).toBe(true);
  try {
    await expect(guard.claim(initial)).resolves.toBe('updated');
  } finally {
    window.dispatchEvent(new Event('pagehide'));
  }
});

it('gives the play lock back when the page closes before the lock is granted', async () => {
  const left = vi.fn();
  const claim = guardTabs(left).claim(saveRevision());
  window.dispatchEvent(new Event('pagehide'));
  await expect(claim).resolves.toBe('busy');
  expect(left).not.toHaveBeenCalled();
  await expect(navigator.locks.request('helgas-katzenspiel/playing', { ifAvailable: true }, (lock) => lock !== null)).resolves.toBe(true);
});
