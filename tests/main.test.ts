// @vitest-environment happy-dom
// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { beforeEach, expect, it, vi } from 'vitest';

const made = vi.hoisted(() => ({ apps: [] as unknown[][], started: 0 }));
vi.mock('../src/ui/styles.css', () => ({}));
vi.mock('../src/app', () => ({
  App: class {
    constructor(...args: unknown[]) {
      made.apps.push(args);
    }
    start = () => {
      made.started++;
      return Promise.resolve();
    };
  },
}));

beforeEach(() => {
  vi.resetModules();
  made.apps.length = 0;
  document.body.innerHTML = '<canvas id="stage"></canvas><div id="ui"></div>';
});

it('puts the game on the page and lets the tests start it', async () => {
  await import('../src/main');
  expect(made.apps).toEqual([[document.querySelector('canvas'), document.querySelector('div')]]);
  const hook = (window as unknown as { __katzen: { app: object; start: () => void } }).__katzen;
  expect(hook.app).toHaveProperty('start');
  expect(made.started).toBe(0);
  hook.start();
  expect(made.started).toBe(1);
});

it.each(['stage', 'ui'])('says what is wrong when the page has no #%s', async (id) => {
  document.getElementById(id)!.remove();
  await expect(import('../src/main')).rejects.toThrow('index.html is missing #stage or #ui');
  expect(made.apps).toEqual([]);
});
