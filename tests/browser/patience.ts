// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { vi } from 'vitest';

/** The time one start of the game may take. It took 3 to 46 s on a busy computer without a graphics card. */
export const START = 90_000;

/** Wait until something is true that the page does by itself. Vitest alone would give up after one second. */
export const eventually = <T>(check: () => T): Promise<T> => vi.waitFor(check, { timeout: START });
