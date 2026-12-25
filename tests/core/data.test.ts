// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/**
 * What there is in the game: things, looks, recipes and the map. The ids and colours are in the saved games
 * of the children who play it, so the snapshots show every change that could lose something.
 */
import { describe, expect, it } from 'vitest';
import { clampSize, cleanName, COATS, coat, sizeName } from '../../src/core/cats';
import { cook, missing, recipe, RECIPES } from '../../src/core/kitchen';
import { cleanLook, DEFAULT_LOOK, EYES, HAIR_COLORS, HAIR_STYLES, MOUTHS, SKINS } from '../../src/core/look';
import { coinsFor, grade, GRADE_NAMES, LEVELS, lesson, makeTask, taskText } from '../../src/core/school';
import { buy, CATALOG, findItem, loadWardrobe, newWardrobe, outfitColor, outfitStyle, owns, SLOT_NAMES, wearItem } from '../../src/core/shop';
import * as world from '../../src/core/world';
import { round } from '../support/play';

/** One line for each thing in a list. */
const lines = (list: readonly object[]) => list.map((thing) => JSON.stringify(thing).replaceAll('"', ''));

describe('things in the shop', () => {
  it('are these', () => {
    expect(lines(CATALOG)).toMatchSnapshot();
    expect(SLOT_NAMES).toMatchSnapshot();
  });

  it('are free at the beginning when they cost nothing', () => {
    expect(newWardrobe()).toMatchSnapshot();
    expect([findItem('egg')?.name, findItem('nothing')]).toEqual(['Ei', undefined]);
  });

  it('cost money, and land where they belong', () => {
    const w = newWardrobe();
    w.money = 40;
    const bought = ['top-himmel', 'food', 'egg', 'deco-bild', 'yarn', 'pan'].map((id) => [buy(w, id), w.money]);
    expect(bought).toEqual([
      ['ok', 37],
      ['ok', 35],
      ['ok', 34],
      ['ok', 29],
      ['ok', 24],
      ['ok', 18],
    ]);
    expect([w.owned.at(-1), w.outfit.top, w.supplies.food, w.pantry.egg, w.deco, w.toys, w.gear, w.wearBackpack]).toEqual([
      ...['top-himmel', 'top-himmel', 1, 1, ['deco-bild'], ['yarn'], ['pan']],
      false,
    ]);
    expect(['top-himmel', 'deco-bild', 'yarn', 'pan', 'nothing'].map((id) => buy(w, id))).toEqual(['owned', 'owned', 'owned', 'owned', 'unknown']);
    expect([buy(w, 'backpack'), w.wearBackpack, buy(w, 'food'), w.supplies.food, w.money]).toEqual(['ok', true, 'ok', 2, 6]);
    expect([buy(w, 'shoes-gold'), buy(w, 'skirt-jeans'), w.money]).toEqual(['poor', 'ok', 0]);
  });

  it('belong to her once she has bought them, except for food', () => {
    const w = newWardrobe();
    const ids = ['top-himmel', 'yarn', 'pan', 'deco-bild', 'food', 'egg', 'nothing'];
    expect(ids.map((id) => owns(w, id))).toEqual(ids.map(() => false));
    w.money = 100;
    for (const id of ids) buy(w, id);
    expect(ids.map((id) => owns(w, id))).toEqual([true, true, true, true, false, false, false]);
  });

  it('are worn in their place, with a colour and a shape', () => {
    const w = newWardrobe();
    expect([outfitColor(w, 'top'), outfitStyle(w, 'top'), outfitColor(w, 'headband'), outfitStyle(w, 'headband')]).toEqual([
      '#ff7eb6',
      'none',
      '#ff9fc6',
      'ears',
    ]);
    w.owned.push('bow-rot', 'food');
    expect([wearItem(w, 'bow-rot'), wearItem(w, 'bow-blau'), wearItem(w, 'food'), wearItem(w, 'nothing')]).toEqual([true, false, false, false]);
    expect([outfitColor(w, 'headband'), outfitStyle(w, 'headband')]).toEqual(['#ff4d5e', 'bow']);
    w.outfit.top = 'food';
    expect([outfitColor(w, 'top'), outfitStyle(w, 'top')]).toEqual(['#ffffff', 'none']);
  });
});

describe('a saved wardrobe', () => {
  it('comes back as it was', () => {
    const saved = {
      ...{ money: 12.9, owned: ['top-himmel', 'shoes-gold'], outfit: { top: 'top-himmel', shoes: 'shoes-gold', nails: 'nails-gold' } },
      ...{ supplies: { food: 1.5, treat: 2, milk: 3 }, toys: ['ball', 'feather'], gear: ['pot', 'backpack'], wearBackpack: true },
      ...{ pantry: { tomato: 1, leek: 2, egg: 3, bread: 4, cheese: 5, apple: 6, dairy: 7, cocoa: 8, orange: 9.9 }, deco: ['deco-bild'] },
      look: { skin: '#5e3a26', hair: '#4aa3ff', hairStyle: 'dutt', eyes: 'froh', mouth: 'katze', freckles: true },
    };
    const w = loadWardrobe(saved);
    expect(w).toEqual({
      ...saved,
      ...{ money: 12, supplies: { food: 1, treat: 2, milk: 3 }, pantry: { ...saved.pantry, orange: 9 } },
      owned: [...newWardrobe().owned, 'top-himmel', 'shoes-gold'],
      outfit: { ...newWardrobe().outfit, top: 'top-himmel', shoes: 'shoes-gold' },
    });
    expect(loadWardrobe({ money: 0, supplies: { food: 0 }, pantry: { egg: 0 } })).toEqual(newWardrobe());
  });

  it.each([
    ...[null, undefined, 'x', 7, {}],
    ...[{ money: '5' }, { money: -1 }, { owned: 'top-himmel' }, { owned: [5, 'food', 'nothing', 'top-rosa'] }],
    ...[{ outfit: 'x' }, { outfit: null }, { outfit: { top: 5 } }, { outfit: { top: 'top-himmel' } }],
    ...[{ supplies: 'x' }, { supplies: null }, { supplies: { food: '2', treat: -1 } }],
    ...[{ toys: 'yarn' }, { toys: ['pan', 'nothing', 5] }, { gear: ['yarn', null] }, { wearBackpack: true }, { hasYarn: 'yes' }],
    ...[{ pantry: 'x' }, { pantry: null }, { pantry: { egg: '2', leek: -1 } }, { deco: 'deco-bild' }, { deco: ['yarn', 5, 'nothing'] }],
  ])('starts new with everything that is broken: %j', (raw) => {
    expect(loadWardrobe(raw)).toEqual(newWardrobe());
  });

  it('has nothing twice, and still knows the first yarn ball', () => {
    const w = loadWardrobe({
      hasYarn: true,
      toys: ['yarn', 'ball', 'ball'],
      gear: ['pan', 'pan'],
      deco: ['deco-bild', 'deco-bild'],
      owned: ['top-himmel', 'top-himmel'],
    });
    expect([w.toys, w.gear, w.deco, w.owned.length]).toEqual([['yarn', 'ball'], ['pan'], ['deco-bild'], newWardrobe().owned.length + 1]);
  });
});

describe('looks', () => {
  it('of cats are these', () => {
    expect(lines(COATS)).toMatchSnapshot();
    expect([coat('lila').name, coat('kariert').id]).toEqual(['Lila', 'orange']);
  });

  it('of the girl are these', () => {
    expect([...lines(SKINS), ...lines(HAIR_COLORS), ...lines(HAIR_STYLES), ...lines(EYES), ...lines(MOUTHS)]).toMatchSnapshot();
    expect(DEFAULT_LOOK).toEqual({ skin: '#ffd2b5', hair: '#8a4b2a', hairStyle: 'zoepfe', eyes: 'rund', mouth: 'laecheln', freckles: false });
  });

  it('of the girl are repaired when a save is broken', () => {
    const mine = { skin: '#c98a5f', hair: '#ff8fc8', hairStyle: 'kurz', eyes: 'glitzer', mouth: 'offen', freckles: true };
    expect(cleanLook(mine)).toEqual(mine);
    for (const raw of [null, 'x', undefined, {}, { skin: 'hell', hair: 5, hairStyle: 'x', eyes: null, mouth: '', freckles: 'yes' }])
      expect(cleanLook(raw)).toEqual(DEFAULT_LOOK);
  });

  it('have sizes with names', () => {
    const sizes = [0.6, 0.75, 0.76, 0.95, 0.96, 1.15, 1.16, 1.4, 1.41, 1.6, Infinity, NaN];
    expect(sizes.map(sizeName)).toEqual(['winzig', 'winzig', 'klein', 'klein', 'mittel', 'mittel', 'groß', 'groß', 'riesig', 'riesig', 'riesig', 'riesig']);
    expect([0.59, 0.6, 1.3, 1.6, 1.61, NaN, Infinity].map(clampSize)).toEqual([0.6, 0.6, 1.3, 1.6, 1.6, 1, 1]);
  });

  it('have tidy names', () => {
    expect([' Mau \t  Mau ', '', '   ', 'abcdefghijklmnopq', 'abcdefghijklmnop'].map((name) => cleanName(name, 'Mimi'))).toEqual([
      ...['Mau Mau', 'Mimi', 'Mimi'],
      ...['abcdefghijklmnop', 'abcdefghijklmnop'],
    ]);
  });
});

describe('recipes', () => {
  it('are these', () => {
    expect(lines(RECIPES)).toMatchSnapshot();
    expect([recipe('kakao')?.name, recipe('nothing')]).toEqual(['Heißer Kakao', undefined]);
  });

  it('need the food and the pan or pot, and use up only the food', () => {
    const w = newWardrobe();
    const omelette = recipe('omelett')!;
    expect(missing(w, omelette)).toEqual(['egg', 'tomato', 'leek', 'pan']);
    Object.assign(w.pantry, { egg: 1, tomato: 2, leek: 1 });
    w.gear.push('pan');
    expect([missing(w, omelette), cook(w, omelette), w.pantry.tomato]).toEqual([['egg'], false, 2]);
    w.pantry.egg = 2;
    expect([missing(w, omelette), cook(w, omelette)]).toEqual([[], true]);
    expect([w.pantry.egg, w.pantry.tomato, w.pantry.leek, w.gear]).toEqual([0, 1, 0, ['pan']]);
  });
});

describe('school', () => {
  /** Dice that give these numbers, then 0.5. */
  const dice =
    (...numbers: number[]) =>
    () =>
      numbers.shift() ?? 0.5;
  const sum = (level: Parameters<typeof makeTask>[1], ...numbers: number[]) => taskText(makeTask(dice(...numbers), level));

  it('has five levels', () => {
    expect(lines(LEVELS)).toEqual([
      '{id:leicht,name:Leicht}',
      '{id:mittel,name:Mittel}',
      '{id:schwer,name:Schwer}',
      '{id:plus-bis-120,name:Plus bis 120}',
      '{id:einmaleins,name:Kleines Einmaleins}',
    ]);
    expect(lesson(dice(), 'leicht')).toHaveLength(5);
  });

  it('asks sums from the smallest to the largest of each level', () => {
    const max = 0.9999;
    expect([sum('leicht', 0, 0), sum('leicht', 0, max), sum('leicht', max, max)]).toEqual(['0 + 1 = ?', '0 + 10 = ?', '9 + 1 = ?']);
    expect([sum('mittel', 0, 0, 0), sum('mittel', 0, 0, max), sum('mittel', 0.49, max, 0)]).toEqual(['2 + 1 = ?', '2 + 18 = ?', '20 + 0 = ?']);
    expect([sum('mittel', 0.5, 0, 0), sum('mittel', 0.5, max, max)]).toEqual(['2 − 1 = ?', '20 − 20 = ?']);
    expect([sum('schwer', 0, 0, 0), sum('schwer', 0.34, 0, max), sum('schwer', 0, max, max)]).toEqual(['10 + 1 = ?', '10 + 90 = ?', '99 + 1 = ?']);
    expect([sum('schwer', 0.35, 0, 0), sum('schwer', 0.69, max, max)]).toEqual(['10 − 1 = ?', '99 − 99 = ?']);
    expect([sum('schwer', 0.7, 0, 0), sum('schwer', max, max, max)]).toEqual(['2 × 2 = ?', '10 × 10 = ?']);
    expect([sum('plus-bis-120', 0, 0), sum('plus-bis-120', max, max), sum('einmaleins', 0, 0), sum('einmaleins', max, max)]).toEqual([
      ...['1 + 100 = ?', '119 + 1 = ?'],
      ...['1 × 1 = ?', '10 × 10 = ?'],
    ]);
  });

  it('offers four answers near the right one, never below zero or above the limit', () => {
    const choices = (level: Parameters<typeof makeTask>[1], ...numbers: number[]) => makeTask(dice(...numbers), level).choices;
    // 5 × 8 = 40, so up to 8 away: 0.4 is below, 0.5 above; the last three dice shuffle.
    expect(choices('einmaleins', 0.4, 0.7, ...[0.4, 0, 0.5, 0.99, 0.4, 0.5], 0.99, 0.99, 0.99)).toEqual([40, 39, 48, 35]);
    expect(choices('einmaleins', 0.4, 0.7, ...[0.4, 0, 0.5, 0.99, 0.4, 0.5], 0, 0, 0)).toEqual([39, 48, 35, 40]);
    // Always the same wrong answer: the rest is filled up from above, or from below at the limit.
    expect(choices('leicht', 0, 0, ...Array<number>(200).fill(0.5), 0.99, 0.99, 0.99)).toEqual([1, 3, 2, 4]);
    expect(choices('leicht', 0, 0, ...Array<number>(200).fill(0), 0.99, 0.99, 0.99)).toEqual([1, 0, 2, 3]);
    expect(choices('einmaleins', 0.99, 0.99, ...Array<number>(200).fill(0.99), 0.99, 0.99, 0.99)).toEqual([100, 97, 98, 99]);
    // 10 × 9 = 90: the largest number of the times tables is still a possible wrong answer.
    expect(choices('einmaleins', 0.95, 0.85, ...[0.9, 0.53, 0.9, 0, 0.1, 0], 0.99, 0.99, 0.99)).toEqual([90, 100, 91, 89]);
  });

  it('has grades with names and pays for them', () => {
    const shares = [1, 0.99, 0.8, 0.79, 0.6, 0.59, 0.4, 0.39, 0.2, 0.19, 0];
    expect(shares.map((share) => grade(share * 100, 100))).toEqual([1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
    expect(grade(0, 0)).toBe(6);
    expect(GRADE_NAMES).toEqual(['', 'sehr gut', 'gut', 'befriedigend', 'ausreichend', 'mangelhaft', 'ungenügend']);
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((g) => coinsFor(g, 'leicht'))).toEqual([0, 10, 7, 5, 3, 1, 0, 0]);
    expect((['leicht', 'mittel', 'schwer', 'plus-bis-120', 'einmaleins'] as const).map((level) => coinsFor(2, level))).toEqual([7, 14, 21, 21, 21]);
  });
});

describe('the map', () => {
  it('has these places', () => {
    const { BUILDINGS, BOWLS, HOUSE_COIN_SPOTS, HOUSE_ENTRY, ROOMS, SHELVES, SHOP_ENTRY, SHOP_TILL_X, SPOTS } = world;
    expect({
      ...{ buildings: lines(BUILDINGS), rooms: lines(ROOMS), spots: lines(SPOTS), shelves: lines(SHELVES) },
      ...{ coins: lines(HOUSE_COIN_SPOTS), bowls: lines(Object.values(BOWLS)), entries: lines([HOUSE_ENTRY, SHOP_ENTRY]), till: SHOP_TILL_X },
      bushes: world.BUSHES.map((b) => [b.x, b.z, b.size].map(round).join(' ')),
      bounds: (['garden', 'house', 'shop'] as const).map((place) => Object.values(world.bounds(place)).join(' ')),
    }).toMatchSnapshot();
    expect(world.hideSpot({ x: 8, z: -2, size: 0.8 })).toEqual({ x: 8, z: -1.4 });
    expect(world.outsideDoor({ id: 'house', x: 60, halfWidth: 6, front: 1.5 })).toEqual({ x: 60, z: expect.closeTo(0.1) as number });
    expect(() => world.spot('nothing' as never)).toThrow('unknown spot nothing');
    expect(world.spot('bed').x).toBe(2048.5);
  });

  it('has hills, level ground at the buildings and a beach', () => {
    const xs = [0, 22, 30, 32, 40, 60, 67, 68, 71, 74, 90, 96, 150, 300, 444, 445, 450, 460, 469, 470, 500, 552, 1499];
    expect(xs.map((x) => `${x}: ${round(world.groundY(x))} ${round(world.sandiness(x))}`)).toMatchSnapshot();
    expect([1500, 2010, 3010].map(world.groundY)).toEqual([0, 0, 0]);
    expect([1499, 1500, 2499, 2500].map(world.placeOf)).toEqual(['garden', 'house', 'house', 'shop']);
  });

  it('has walls and doors', () => {
    const wall = (place: world.Place, ...xs: number[]) => xs.map((x) => round(world.maxZAt(place, x)));
    expect(wall('garden', 53.59, 53.61, 60, 66.39, 66.41, 96, 22)).toEqual([2.6, 0.85, 0.85, 0.85, 2.6, 1.05, 0.95]);
    expect(wall('shop', 3001.69, 3001.71, 3003.5, 3005.29, 3005.31, 3007.5, 3010.94, 3010.96, 3012, 3016.5, 3020.5)).toEqual([
      ...[1.9, 0.95, 0.95, 0.95, 1.9, 0.95, 0.95],
      ...[1.9, 1.9, 0.95, 0.95],
    ]);
    expect(wall('house', 2003.5)).toEqual([1.9]);
    const door = (x: number, z: number) => world.doorAt(x, z)?.id ?? null;
    expect([door(60, 0.41), door(60, 0.39), door(61.09, 1), door(61.11, 1), door(58.91, 1), door(96, 1), door(22, 1), door(40, 1)]).toEqual([
      ...['house', null, 'house', null, 'house'],
      ...['shop', 'school', null],
    ]);
  });
});
