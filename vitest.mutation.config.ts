// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import viteConfig from './vite.config.ts';

// Stryker cannot choose a Vite mode, so this file selects the unit and browser tests for it.
export default viteConfig({ command: 'serve', mode: 'whole-game-coverage' });
