// @vitest-environment happy-dom
// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/** Keeping the game in the browser, and letting only one tab play. The keys are those of games already saved. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Locks } from '../support/locks';
import { Game } from '../../src/core/game';
import { clearSave, guardTabs, hasSave, loadGame, saveGame, saveRevision } from '../../src/ui/save';

const SAVE = 'helgas-katzenspiel/save';
const OLD = 'helgas-katzenspiel/wardrobe';
const LOCK = 'helgas-katzenspiel/playing';

/** The page does not end between two tests, so what it listens to is forgotten here. */
let listening: [string, EventListener][];

beforeEach(() => {
  localStorage.clear();
  listening = [];
  const add = window.addEventListener.bind(window);
  vi.spyOn(window, 'addEventListener').mockImplementation((type: string, listener: unknown) => {
    listening.push([type, listener as EventListener]);
    add(type, listener as EventListener);
  });
});

afterEach(() => {
  for (const [type, listener] of listening) window.removeEventListener(type, listener);
  vi.restoreAllMocks();
});

function rich(money: number): Game {
  const game = new Game();
  game.earn(money);
  return game;
}

describe('the saved game', () => {
  it('is found, read, and forgotten again', () => {
    expect(hasSave()).toBe(false);
    expect(loadGame().money).toBe(0);
    expect(saveGame(rich(9))).toBe(true);
    expect(Object.keys(localStorage)).toEqual([SAVE]);
    expect(hasSave()).toBe(true);
    expect(loadGame().money).toBe(9);
    localStorage.setItem(OLD, '{}');
    clearSave();
    expect(localStorage).toHaveLength(0);
  });

  it('is also found when it is from before whole games were saved, unless there is a newer one', () => {
    localStorage.setItem(OLD, '{"money":17,"toys":["ball"]}');
    expect(hasSave()).toBe(true);
    expect(loadGame().wardrobe).toMatchObject({ money: 17, toys: ['ball'] });
    saveGame(rich(3));
    expect(loadGame().money).toBe(3);
  });

  it('may be broken', () => {
    localStorage.setItem(SAVE, '{');
    expect(hasSave()).toBe(false);
    expect(loadGame().money).toBe(0);
  });

  it('has a revision that changes with either of the two', () => {
    expect(saveRevision()).toBe('\u0000');
    localStorage.setItem(SAVE, 'new');
    localStorage.setItem(OLD, 'old');
    expect(saveRevision()).toBe('new\u0000old');
  });

  it('may be forbidden by the browser', () => {
    const denied = () => {
      throw new DOMException('no storage here', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: denied, setItem: denied, removeItem: denied });
    try {
      expect([hasSave(), loadGame().money, saveRevision(), saveGame(new Game())]).toEqual([false, 0, '', false]);
      expect(clearSave).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('one tab at a time', () => {
  let locks: Locks;
  const leave = () => window.dispatchEvent(new Event('pagehide'));

  beforeEach(() => {
    locks = new Locks().install();
  });

  it('plays with the saved game it has loaded', async () => {
    const guard = guardTabs(vi.fn());
    const loaded = saveRevision();
    await expect(guard.claim(loaded)).resolves.toBe('fresh');
    expect([...locks.held]).toEqual([LOCK]);
    // It keeps the lock, so asking again is no problem.
    await expect(guard.claim(loaded)).resolves.toBe('fresh');
    saveGame(new Game());
    await expect(guard.claim(loaded)).resolves.toBe('updated');
  });

  it('notices a newer saved game when it gets its turn', async () => {
    const guard = guardTabs(vi.fn());
    const loaded = saveRevision();
    saveGame(new Game());
    await expect(guard.claim(loaded)).resolves.toBe('updated');
    expect([...locks.held]).toEqual([LOCK]);
  });

  it('has to wait while another tab plays, and can try again', async () => {
    locks.held.add(LOCK);
    const left = vi.fn();
    const guard = guardTabs(left);
    await expect(guard.claim(saveRevision())).resolves.toBe('busy');
    locks.held.clear();
    await expect(guard.claim(saveRevision())).resolves.toBe('fresh');
    leave();
    expect(left).toHaveBeenCalledOnce();
  });

  it('saves and lets the next tab play when it is closed', async () => {
    const left = vi.fn(() => {
      // Saving comes first: the next tab reads the game as soon as it has the lock.
      expect([...locks.held]).toEqual([LOCK]);
    });
    const guard = guardTabs(left);
    await guard.claim(saveRevision());
    leave();
    await vi.waitFor(() => {
      expect([...locks.held]).toEqual([]);
    });
    expect(left).toHaveBeenCalledOnce();
    await expect(guard.claim(saveRevision())).resolves.toBe('busy');
    leave();
    expect(left).toHaveBeenCalledOnce();
  });

  it('saves nothing when it is closed without having played', async () => {
    const left = vi.fn();
    const claim = guardTabs(left).claim(saveRevision());
    leave();
    await expect(claim).resolves.toBe('busy');
    expect(left).not.toHaveBeenCalled();
    expect([...locks.held]).toEqual([]);
  });

  it('does not play when the browser has no locks or forbids them', async () => {
    locks.refuse = true;
    await expect(guardTabs(vi.fn()).claim(saveRevision())).resolves.toBe('unavailable');
    vi.stubGlobal('navigator', {});
    try {
      await expect(guardTabs(vi.fn()).claim(saveRevision())).resolves.toBe('unavailable');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('starts over when the browser brings a closed page back, but not when it is first shown', () => {
    const reload = vi.spyOn(window.location, 'reload').mockImplementation(() => undefined);
    guardTabs(vi.fn());
    window.dispatchEvent(new Event('pageshow'));
    expect(reload).not.toHaveBeenCalled();
    leave();
    window.dispatchEvent(new Event('pageshow'));
    expect(reload).toHaveBeenCalledOnce();
  });
});
