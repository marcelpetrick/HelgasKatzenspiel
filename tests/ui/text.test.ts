// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/** Everything the game says. The snapshot is the list to read through when a sentence changes. */
import { describe, expect, it } from 'vitest';
import type { Cat, Focus, GroundToy } from '../../src/core/game';
import { BUILDINGS, SHELVES, SPOTS } from '../../src/core/world';
import { TEXT } from '../../src/ui/text';

const cat = (mood: Cat['mood']): Focus => ({ kind: 'cat', cat: { name: 'Mimi', mood } as Cat });
const table = SPOTS.find(({ id }) => id === 'table')!;

describe('the texts', () => {
  it('that never change', () => {
    // Texts that depend on something are functions; JSON leaves them out.
    expect(JSON.parse(JSON.stringify(TEXT))).toMatchSnapshot();
  });

  it('for doors, shelves and the things in the house', () => {
    expect([
      ...BUILDINGS.map((building) => TEXT.prompt({ kind: 'door', building }, false)),
      ...SHELVES.map((shelf) => TEXT.prompt({ kind: 'shelf', shelf }, false)),
      ...SPOTS.map((spot) => TEXT.prompt({ kind: 'spot', spot }, false)),
    ]).toMatchSnapshot();
  });

  it('for cats, toys and a meal on the table', () => {
    const toy = (kind: string): Focus => ({ kind: 'toy', toy: { kind } as GroundToy });
    expect([TEXT.prompt(null, false), TEXT.prompt(cat('sit'), false), TEXT.prompt(cat('sit'), true), TEXT.prompt(cat('carried'), true)]).toEqual([
      '',
      'Enter: Mimi streicheln 💕 · N: hochnehmen',
      'Enter: Mimi streicheln 💕',
      'Enter: Mimi kuscheln 💕 · N: absetzen',
    ]);
    expect(['yarn', 'ball', 'mouse', 'old'].map((kind) => TEXT.prompt(toy(kind), false))).toEqual([
      'Enter: Wollknäuel aufheben',
      'Enter: Glöckchenball aufheben',
      'Enter: Spielzeugmaus aufheben',
      'Enter: Spielzeug aufheben',
    ]);
    const spot = (id: string, meal: string | null) => TEXT.prompt({ kind: 'spot', spot: { ...table, id: id as typeof table.id } }, false, meal);
    expect([spot('table', 'spiegelei'), spot('table', 'kakao'), spot('table', 'old'), spot('table', null), spot('bed', 'kakao')]).toEqual([
      'Enter: Spiegelei essen 🍳',
      'Enter: Heißer Kakao trinken ☕',
      'Hier auf dem Tisch liegen manchmal Münzen',
      'Hier auf dem Tisch liegen manchmal Münzen',
      'Das Bett — gemütlich! 💤',
    ]);
  });

  it('for what happened', () => {
    expect([
      ...[TEXT.muted(true), TEXT.muted(false), TEXT.catsCount(1), TEXT.catsCount(2), TEXT.inHouse('Bad')],
      ...(['food', 'treat', 'milk'] as const).map(TEXT.noSupply),
      ...[TEXT.noToy('none'), TEXT.noToy('lying'), TEXT.backpackIn('Mimi'), TEXT.squabble('Mimi', 'Felix')],
      ...[TEXT.seekFound('Mimi', 0), TEXT.seekFound('Mimi', 2), TEXT.seekDone(12), TEXT.seeking(1, 4)],
      ...[TEXT.kitten('Mimi'), TEXT.newCat('Mimi'), TEXT.coinFaster(1), TEXT.coinFaster(2)],
    ]).toMatchSnapshot();
  });

  it('for cooking and eating', () => {
    expect([
      ...['spiegelei', 'kakao', 'old'].map(TEXT.cooked),
      ...['spiegelei', 'kakao', 'old'].map((id) => TEXT.meal(id, true)),
      TEXT.meal('spiegelei', false),
    ]).toMatchSnapshot();
  });

  it('for searching and filling the bowls', () => {
    expect([
      ...[TEXT.searched('fridge', 0), TEXT.searched('cupboard', 1), TEXT.searched('bathCabinet', 2), TEXT.searched('wardrobe', 3)],
      ...SPOTS.map(({ id }) => TEXT.searched(id, 0)),
      ...[
        TEXT.bowls(true, true, false),
        TEXT.bowls(true, false, true),
        TEXT.bowls(false, false, true),
        TEXT.bowls(true, false, false),
        TEXT.bowls(false, false, false),
      ],
    ]).toMatchSnapshot();
  });

  it('for the shop, school and the cats', () => {
    const { shop, school, catsMenu } = TEXT;
    expect([
      ...[shop.have(2), shop.bought('Ei'), school.progress(1, 5), school.wrong(7), school.score(4, 5), school.coins(21)],
      ...[catsMenu.kitten(20), catsMenu.grown(5), catsMenu.love(3), ...(['garden', 'house', 'shop'] as const).map(catsMenu.where)],
    ]).toMatchSnapshot();
  });
});
