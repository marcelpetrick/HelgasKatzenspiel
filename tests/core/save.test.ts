// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/** Saved games stay readable: the exact format, and what is repaired when something is broken. */
import { describe, expect, it } from 'vitest';
import { Game } from '../../src/core/game';
import { restore, snapshot } from '../../src/core/save';
import { groundY } from '../../src/core/world';
import { facts, put, quiet } from '../support/play';

/** A small game with something of everything. */
function played(): Game {
  const game = quiet(300);
  game.girl.z = 1;
  put(game, { name: 'Mimi', coat: 'lila', size: 1.2, growth: 1.1, x: 310, z: -1, love: 5, plump: 0.25 });
  put(game, { name: 'Felix', mood: 'carried' });
  put(game, { name: 'Luna', mood: 'backpack' });
  Object.assign(game.girl, { carrying: 1, backpack: [2], boost: 30 });
  Object.assign(game, { hearts: 7, heartsSinceCoin: 2, heartsSinceKitten: 11, meal: 'kakao' });
  Object.assign(game.wardrobe, { money: 9, gear: ['backpack'], wearBackpack: true, toys: ['yarn'] });
  Object.assign(game.spotCoins, { fridge: 3, cupboard: 0, bathCabinet: 2 });
  game.kitchenBowl('milk').portions = 1;
  game.pushBowl({ kind: 'food', x: 320, z: 0.5, place: 'garden', portions: 2 });
  game.pushToy({ kind: 'yarn', x: 330, z: -0.5, place: 'garden' });
  game.pushCoin({ x: 340, y: 1.5, z: 2, place: 'garden' });
  return game;
}

/** What `restore` makes of a save with this in it; the rest is as empty as it can be. */
const load = (raw: object) =>
  restore({ version: 2, cats: [{ name: 'Mimi' }, { name: 'Felix' }, { name: 'Luna' }, { name: 'Tiger' }, { name: 'Kitty' }], ...raw });

describe('a saved game', () => {
  it('looks like this', () => {
    const { wardrobe, ...rest } = snapshot(played());
    expect(rest).toMatchSnapshot();
    expect([wardrobe.money, wardrobe.gear, wardrobe.toys]).toEqual([9, ['backpack'], ['yarn']]);
  });

  it('comes back exactly as it was', () => {
    const saved = snapshot(played());
    const back = restore(JSON.parse(JSON.stringify(saved)));
    expect(snapshot(back)).toEqual(saved);
    expect(back.cats.map((c) => facts(c, 'name', 'mood', 'x', 'place'))).toEqual([
      ['Mimi', 'sit', 310, 'garden'],
      ['Felix', 'carried', 301, 'garden'],
      ['Luna', 'backpack', 301, 'garden'],
    ]);
    expect([back.girl.carrying, back.girl.backpack, back.girl.y]).toEqual([1, [2], groundY(300)]);
    expect(back.drainEvents()).toEqual([]);
  });

  it('does not change any more while the game goes on, and forgets cats that are gone', () => {
    const game = played();
    const saved = snapshot(game);
    game.wardrobe.gear.push('pan');
    game.spotCoins.fridge = 0;
    expect([saved.wardrobe.gear, saved.spotCoins.fridge]).toEqual([['backpack'], 3]);
    game.girl.backpack = [99, 2];
    game.girl.carrying = null;
    expect([snapshot(game).girl.backpack, snapshot(game).girl.carrying]).toEqual([[2], null]);
  });
});

describe('something else than a saved game', () => {
  it.each([null, 'x', 5, {}, { version: 3, hearts: 5 }, { version: '2' }])('is a new game: %j', (raw) => {
    expect(snapshot(restore(raw))).toEqual(snapshot(new Game()));
  });

  it('can still have a wardrobe worth keeping', () => {
    expect(restore({ wardrobe: { money: 8 } }).money).toBe(8);
    const empty = restore({ version: 2, wardrobe: { money: 8 }, hearts: 5, cats: [] });
    expect([empty.money, empty.hearts, empty.cats.length, empty.coins.length]).toEqual([8, 5, 6, 0]);
  });
});

describe('broken parts', () => {
  it('of a cat become those of a normal cat', () => {
    const cat = (raw: object) => facts(load({ cats: [raw] }).cats[0], 'name', 'coat', 'size', 'growth', 'place', 'x', 'z', 'love', 'plump');
    expect(cat({})).toEqual(['Mimi', 'orange', 1, 1, 'garden', 7, 0, 0, 0]);
    expect(cat({ name: 5, coat: 'x', size: 'big', growth: null, place: 'moon', x: 'left', z: NaN, love: 'much', plump: 'no' })).toEqual([
      'Mimi',
      'orange',
      1,
      1,
      'garden',
      7,
      0,
      0,
      0,
    ]);
    expect(cat({ name: ' Mau ', coat: 'gold', size: 9, growth: 9, place: 'shop', x: 9999, z: 9, love: 3.7, plump: 9 })).toEqual([
      'Mau',
      'gold',
      1.6,
      1.25,
      'shop',
      3023.2,
      1.9,
      3,
      1,
    ]);
    expect(cat({ size: 0, growth: 0, x: -9, z: -9, love: -3, plump: -1 })).toEqual(['Mimi', 'orange', 0.6, 0.5, 'garden', 2, -3.2, 0, 0]);
  });

  it('of the list of cats are left out, and there are never too many', () => {
    expect(load({ cats: [null, 'x', { name: 'Mau' }] }).cats.map((c) => c.name)).toEqual(['Mau']);
    expect(load({ cats: Array.from({ length: 20 }, () => ({})) }).cats).toHaveLength(16);
    expect(load({ cats: 'x' }).cats).toHaveLength(6);
  });

  it('of the counters start at zero', () => {
    const counters = (raw: object) => facts(load(raw), 'hearts', 'heartsSinceCoin', 'heartsSinceKitten');
    expect(counters({ hearts: 70.9, heartsSinceCoin: 5.9, heartsSinceKitten: 65.9 })).toEqual([70, 1, 5]);
    expect(counters({ hearts: -1, heartsSinceCoin: -1, heartsSinceKitten: -1 })).toEqual([0, 0, 0]);
    expect(counters({ hearts: 'x', heartsSinceCoin: null, heartsSinceKitten: Infinity })).toEqual([0, 0, 0]);
  });

  it('of coins and cupboards are repaired or left out', () => {
    const coins = load({ coins: [null, {}, { x: 9999, y: 3, z: 9, place: 'house' }] }).coins.map((c) => facts(c, 'place', 'x', 'z', 'y'));
    expect(coins).toEqual([
      ['garden', 7, 0, Math.round((groundY(7) + 0.8) * 1000) / 1000],
      ['house', 2051.2, 1.9, 3],
    ]);
    expect(load({ coins: Array.from({ length: 300 }, () => ({})) }).coins).toHaveLength(200);
    expect(load({ coins: 'x' }).coins).toEqual([]);
    const cupboards = (raw: unknown) => facts(load({ spotCoins: raw }).spotCoins, 'fridge', 'cupboard', 'bathCabinet', 'wardrobe', 'bed');
    expect(cupboards({ fridge: 9, cupboard: -1, bathCabinet: 2.9, bed: 2 })).toEqual([3, 0, 2, 0, 0]);
    expect(cupboards('x')).toEqual([1, 1, 1, 1, 0]);
  });

  it('of bowls are repaired or left out', () => {
    const bowls = (raw: unknown) => load({ bowls: raw }).bowls.map((b) => facts(b, 'kind', 'portions', 'x', 'z', 'place', 'fixed').join(' '));
    const kitchen = ['milk 0 2008.3 -0.6 house true', 'food 0 2009.7 -0.6 house true'];
    expect(bowls('x')).toEqual(kitchen);
    expect(bowls([null, {}, { portions: 0 }, { portions: 1.9 }, { kind: 'milk', portions: 9, x: 9999, z: 9, place: 'shop' }])).toEqual([
      ...kitchen,
      'food 1 7 0 garden false',
      'milk 2 3023.2 1.9 shop false',
    ]);
    expect(
      bowls([
        { kind: 'food', fixed: true, portions: 9 },
        { kind: 'milk', fixed: true, portions: -1 },
      ]),
    ).toEqual([kitchen[0], 'food 3 2009.7 -0.6 house true']);
    expect(bowls(Array.from({ length: 30 }, () => ({ portions: 1 })))).toHaveLength(22);
    // The first version only knew whether the two in the kitchen were full.
    expect(bowls({ milk: true, food: true })).toEqual(['milk 2 2008.3 -0.6 house true', 'food 3 2009.7 -0.6 house true']);
    expect(bowls({ milk: 1, food: 'yes' })).toEqual(kitchen);
  });

  it('of toys are left out, also those she never bought or has twice', () => {
    const toys = (raw: unknown) =>
      load({ wardrobe: { toys: ['yarn', 'mouse', 'feather'] }, toys: raw }).toys.map((t) => facts(t, 'kind', 'x', 'z', 'place').join(' '));
    expect(
      toys([
        null,
        { kind: 'x' },
        { kind: 'feather' },
        { kind: 'ball' },
        { kind: 'yarn' },
        { kind: 'yarn', x: 30 },
        { kind: 'mouse', x: 9999, z: -9, place: 'house' },
      ]),
    ).toEqual(['yarn 7 0 garden', 'mouse 2051.2 -2.6 house']);
    expect(toys('x')).toEqual([]);
    expect(load({ wardrobe: { toys: ['ball'] }, toys: [{ kind: 'ball' }] }).toys).toHaveLength(1);
  });

  it('of the meal and the girl are repaired', () => {
    expect([load({ meal: 'kakao' }).meal, load({ meal: 'x' }).meal, load({ meal: 5 }).meal]).toEqual(['kakao', null, null]);
    const girl = (raw: unknown) => facts(load({ girl: raw }).girl, 'place', 'x', 'z', 'boost', 'carrying');
    expect(girl('x')).toEqual(['garden', 46, -1, 0, null]);
    expect(girl({ place: 'house', x: 9999, z: 9, boost: 99, carrying: 1 })).toEqual(['house', 2051.2, 1.9, 60, 1]);
    expect(girl({ x: null, z: 'x', boost: -5, carrying: 9 })).toEqual(['garden', 46, -1, 0, null]);
    expect(girl({ carrying: '1' })[4]).toBeNull();
    expect(load({ girl: { place: 'shop', x: 3010, carrying: 1 } }).cats[1]).toMatchObject({ mood: 'carried', place: 'shop' });
  });

  it('of the backpack are left out, and it holds three cats', () => {
    const pack = (backpack: unknown, wearBackpack = true) => {
      const game = load({ wardrobe: { gear: ['backpack'], wearBackpack }, girl: { place: 'house', x: 2010, carrying: 0, backpack } });
      return [game.girl.backpack, game.cats.filter((c) => c.mood === 'backpack' && c.place === 'house').length];
    };
    expect(pack([1, 2])).toEqual([[1, 2], 2]);
    expect(pack([0, 1, 1, 'x', 99, 2, 3, 4])).toEqual([[1, 2, 3], 3]);
    expect([pack([1], false), pack('x')]).toEqual([
      [[], 0],
      [[], 0],
    ]);
  });
});

it('a house from the first version is found again where it is now', () => {
  const x = (place: string, at: number) => load({ version: 1, cats: [{ place, x: at }] }).cats[0].x;
  expect([x('house', 410), x('house', 1499), x('house', 2010), x('garden', 410)]).toEqual([2010, 2051.2, 2010, 410]);
  expect(x('house', 1500)).toBe(2000.8);
});
