// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

describe('a mutation run', () => {
  interface Config {
    default: { test: Record<string, unknown>; timeoutMS: number; vitest: { configFile: string } };
  }

  it('lets Stryker stop a slow mutant, long before a time limit of Vitest does', async () => {
    vi.stubEnv('MUTATION_SHARD', 'core-game');
    const { default: stryker } = (await import(resolve('stryker.config.mjs'))) as Config;
    const { default: vitest } = (await import(resolve(stryker.vitest.configFile))) as Config;
    expect(vitest.test.testTimeout).toBeGreaterThanOrEqual(4 * stryker.timeoutMS);
    expect(vitest.test.hookTimeout).toBeGreaterThanOrEqual(4 * stryker.timeoutMS);
  });

  it('does not report noticed changes as errors of the run on GitHub', async () => {
    const { default: vitest } = (await import(resolve('vitest.mutation.config.ts'))) as Config;
    expect(vitest.test.reporters).toEqual(['default']);
  });

  it('uses only the tests that run in Node', async () => {
    const { default: vitest } = (await import(resolve('vitest.mutation.config.ts'))) as Config;
    expect(vitest.test.projects).toBeUndefined();
    expect(vitest.test.browser).toBeUndefined();
    expect(vitest.test.exclude).toEqual(expect.arrayContaining(['tests/browser/**', 'tests/scripts/**']));
  });
});
