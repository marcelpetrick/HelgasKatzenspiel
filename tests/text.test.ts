// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { expect, it } from 'vitest';
import { sizeName } from '../src/core/cats';
import { Game } from '../src/core/game';
import { BUILDINGS, SPOTS } from '../src/core/world';
import { TEXT } from '../src/ui/text';

it('provides singular cat counts and a label for an unavailable size', () => {
  expect(TEXT.catsCount(1)).toBe('1 Katze');
  expect(sizeName(NaN)).toBe('riesig');
});

it('varies the interaction hint when hands are full or a toy is on the ground', () => {
  const game = new Game();
  const [cat] = game.cats;
  expect(TEXT.prompt({ kind: 'cat', cat }, true)).not.toContain('N: hochnehmen');
  expect(TEXT.prompt({ kind: 'door', building: BUILDINGS[0] }, false)).toContain('Haus');
  const toy = game.pushToy({ kind: 'yarn', x: 25, z: 0, place: 'garden' });
  expect(TEXT.prompt({ kind: 'toy', toy }, false)).toContain('Wollknäuel');
  expect(TEXT.prompt({ kind: 'toy', toy: { ...toy, kind: 'retired-toy' as typeof toy.kind } }, false)).toBe('Enter: Spielzeug aufheben');
  expect(TEXT.noToy('lying')).toContain('auf dem Boden');
});

it('distinguishes drinks, meals and stale recipe identifiers', () => {
  const table = { kind: 'spot' as const, spot: SPOTS.find(({ id }) => id === 'table')! };
  expect(TEXT.prompt(table, false, 'kakao')).toContain('trinken');
  expect(TEXT.prompt(table, false, 'retired-recipe')).toBe(TEXT.prompt(table, false));
  expect(TEXT.cooked('kakao')).toContain('Zum Wohl');
  expect(TEXT.cooked('retired-recipe')).toContain('Essen');
  expect(TEXT.meal('spiegelei', true)).toContain('Lecker');
  expect(TEXT.meal('retired-recipe', true)).toContain('das Essen');
  expect(TEXT.bowls(true, false, false)).toContain('Milch steht bereit');
});
