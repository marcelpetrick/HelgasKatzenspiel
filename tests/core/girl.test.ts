// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/** What the girl does, step by step and with exact numbers: walking, flying, doors, and everything she can use. */
import { describe, expect, it } from 'vitest';
import type { Focus, Game } from '../../src/core/game';
import { groundY } from '../../src/core/world';
import { facts, luck, put, quiet, round, step, steps } from '../support/play';

const height = (game: Game) => round(game.girl.y - groundY(game.girl.x));
const where = (game: Game) => facts(game.girl, 'place', 'x', 'z');
/** What Enter would use now, in one word. */
function inFront(focus: Focus): string | null {
  if (!focus) return null;
  if (focus.kind === 'cat') return focus.cat.name;
  if (focus.kind === 'toy') return focus.toy.kind;
  if (focus.kind === 'door') return focus.building.id;
  return focus.kind === 'spot' ? focus.spot.id : focus.shelf.id;
}

describe('walking', () => {
  it.each([
    [{ right: true }, 300.6, 0, 1],
    [{ left: true }, 299.4, 0, -1],
    [{ left: true, right: true }, 300, 0, -1],
    [{ up: true }, 300, 0.45, -1],
    [{ down: true }, 300, -0.45, -1],
    [{ up: true, down: true }, 300, 0, -1],
    [{ right: true, down: true }, 300.6, -0.45, 1],
  ])('with %j', (keys, x, z, facing) => {
    const game = quiet();
    game.girl.facing = -1;
    expect(step(game, keys)).toEqual([]);
    expect(facts(game.girl, 'x', 'z', 'facing', 'onGround')).toEqual([x, z, facing, true]);
    expect(game.girl.y).toBe(groundY(game.girl.x));
  });

  it('ends where the world ends', () => {
    const game = quiet(2.3);
    steps(game, 5, { left: true, down: true });
    steps(game, 5, { down: true });
    expect(where(game)).toEqual(['garden', 2, -3.2]);
    Object.assign(game.girl, { x: 551.8 });
    steps(game, 20, { right: true, up: true });
    expect(where(game)).toEqual(['garden', 552, 2.6]);
    const inside = quiet(2001);
    steps(inside, 10, { left: true, up: true });
    expect(where(inside)).toEqual(['house', 2000.8, 1.9]);
  });

  it('stops at the side of a building instead of jumping in front of it', () => {
    // The house wall begins 6.4 from its middle at x = 60.
    const game = quiet(53.5);
    game.girl.z = 2;
    steps(game, 3, { right: true });
    expect(where(game)).toEqual(['garden', 53.5, 2]);
    game.girl.z = 0.85;
    step(game, { right: true });
    expect(where(game)).toEqual(['garden', 54.1, 0.85]);
    steps(game, 3, { up: true });
    expect(where(game)).toEqual(['garden', 54.1, 0.85]);
  });
});

describe('jumping and flying', () => {
  /** How high she is after each step. */
  const heights = (game: Game, count: number, input = {}) => Array.from({ length: count }, () => (step(game, input), height(game)));

  it('jumps once and falls back quickly', () => {
    const game = quiet();
    expect(step(game, { jump: true })).toEqual([{ type: 'jump' }]);
    expect(facts(game.girl, 'vy', 'onGround')).toEqual([8.3, false]);
    // No second jump in the air.
    expect(step(game, { jump: true })).toEqual([]);
    expect(height(game)).toBe(1.34);
    expect(heights(game, 4)).toEqual([1.53, 1.4, 0.95, 0.18]);
    expect(step(game)).toEqual([{ type: 'land' }]);
    expect([height(game), ...facts(game.girl, 'vy', 'onGround')]).toEqual([0, 0, true]);
    expect(step(game)).toEqual([]);
  });

  it('rises evenly while Space is held, stays below the ceiling, and floats down gently', () => {
    const game = quiet();
    step(game, { jump: true, fly: true });
    expect(heights(game, 6, { fly: true })).toEqual([1.34, 1.94, 2.54, 3.14, 3.74, 4.34]);
    expect(heights(game, 12, { fly: true })).toEqual([4.94, 5.54, 6.14, 6.74, 7.34, 7.94, 8.54, 9.14, 9.42, 9.38, 9.03, 8.68]);
    expect(heights(game, 3)).toEqual([8.33, 7.98, 7.63]);
    // Close to the ground she falls like after a jump again.
    game.girl.y = groundY(300) + 2.5;
    game.girl.vy = -3.5;
    expect(heights(game, 2)).toEqual([1.83, 0.84]);
  });

  it('flies twice as high after a good meal, but not indoors, and only for a while', () => {
    const highest = (game: Game) => {
      game.girl.boost = 5;
      step(game, { jump: true, fly: true });
      return Math.max(...heights(game, 60, { fly: true }));
    };
    const garden = quiet();
    expect(highest(garden)).toBeGreaterThan(18);
    expect(garden.girl.boost).toBe(0);
    expect(highest(quiet(2010))).toBe(4.02);
    expect(highest(quiet(3012))).toBe(4.02);
    const game = quiet();
    game.girl.boost = 0.25;
    step(game);
    expect(round(game.girl.boost)).toBe(0.15);
  });
});

describe('doors', () => {
  it.each([
    [60, ['house', 2022, 0.4], 'place'],
    [96, ['shop', 3012, 0.4], 'place'],
    [22, ['garden', 22, 0.1], 'openSchool'],
  ])('at x = %i lead inside', (x, there, event) => {
    for (const key of ['pet', 'enter']) {
      const game = quiet(x);
      // Half a step to the side and a step in front of the door is close enough.
      Object.assign(game.girl, { x: x + 1, z: 0.6, vy: 5 });
      expect(step(game, { [key]: true })).toEqual([event === 'place' ? { type: 'place', place: there[0] } : { type: event }]);
      expect(where(game)).toEqual(event === 'place' ? there : ['garden', x + 1, 0.1]);
      expect([height(game), game.girl.vy > 0, game.girl.onGround]).toEqual([0, event !== 'place', true]);
    }
  });

  it('are only used right in front of them, and not while flying', () => {
    const uses = (more: object) => {
      const game = quiet(60);
      Object.assign(game.girl, { z: 0.6, ...more });
      return step(game, { enter: true }, 0).length;
    };
    expect(uses({})).toBe(1);
    expect(uses({ z: 0.39 })).toBe(0);
    expect(uses({ x: 58.89 })).toBe(0);
    expect(uses({ x: 58.91 })).toBe(1);
    expect(uses({ x: 61.11 })).toBe(0);
    expect(uses({ onGround: false, y: 8 })).toBe(0);
  });

  it('open by walking into them, but only after letting go of the key once', () => {
    const game = quiet(60);
    game.girl.z = 0.3;
    // 0.45 a step: at 0.75 she is still too far away, at the wall she walks in.
    expect(step(game, { up: true })).toEqual([]);
    expect(step(game, { up: true })).toEqual([{ type: 'place', place: 'house' }]);
    expect(step(game, { enter: true, up: true })).toEqual([{ type: 'place', place: 'garden' }]);
    expect(where(game)).toEqual(['garden', 60, -0.2]);
    expect(steps(game, 10, { up: true })).toEqual([]);
    step(game);
    expect(step(game, { up: true })).toEqual([{ type: 'place', place: 'house' }]);
  });

  it('lead out again, next to where she went in', () => {
    const house = quiet(2020.2);
    expect(step(house, { enter: true })).toEqual([{ type: 'place', place: 'garden' }]);
    expect(where(house)).toEqual(['garden', 60, -0.2]);
    const shop = quiet(3013.7);
    step(shop, { enter: true });
    expect(where(shop)).toEqual(['garden', 96, 0]);
    const far = quiet(2020.1);
    expect(step(far, { enter: true })).toEqual([]);
    expect(where(far)).toEqual(['house', 2020.1, 0]);
  });

  it('let the cats in her arms and in the backpack come along', () => {
    const game = quiet(60);
    game.girl.z = 0.6;
    const [held, packed, other] = [put(game), put(game), put(game)];
    Object.assign(held, { mood: 'carried' });
    Object.assign(packed, { mood: 'backpack' });
    Object.assign(game.girl, { carrying: held.id, backpack: [packed.id] });
    step(game, { enter: true }, 0);
    expect([held, packed, other].map((c) => [c.place, c.x, c.z])).toEqual([
      ['house', 2022, 0.4],
      ['house', 2022, 0.4],
      ['garden', 61, 0.6],
    ]);
  });

  it('lead home after school', () => {
    const game = quiet(22);
    game.goHome();
    expect(where(game)).toEqual(['house', 2022, 0.4]);
  });
});

describe('what is in front of her', () => {
  it('is the nearest cat in reach', () => {
    const game = quiet();
    const near = (cat: object) => {
      const added = put(game, { name: 'Mimi', ...cat });
      const seen = inFront(game.focus());
      game.cats.splice(game.cats.indexOf(added));
      return seen;
    };
    expect(near({ x: 302.2 })).toBe('Mimi');
    expect(near({ x: 302.21 })).toBeNull();
    expect(near({ x: 301.4, z: 1.7 })).toBeNull();
    expect(near({ place: 'house' })).toBeNull();
    expect(near({ y: groundY(300) + 2.49 })).toBe('Mimi');
    expect(near({ y: groundY(300) + 2.5 })).toBeNull();
    for (const mood of ['carried', 'backpack', 'hidden', 'toHide']) expect(near({ mood })).toBeNull();
    put(game, { name: 'Far', x: 301.5 });
    put(game, { name: 'Near', x: 299 });
    put(game, { name: 'Middle', x: 301.2 });
    expect(inFront(game.focus())).toBe('Near');
  });

  it('is a toy on the floor when no cat is there, then a door, then the cat in her arms', () => {
    const game = quiet(60);
    game.girl.z = 0.6;
    const held = put(game, { name: 'Held', mood: 'carried' });
    game.girl.carrying = held.id;
    expect(inFront(game.focus())).toBe('house');
    game.pushToy({ kind: 'ball', x: 61.4, z: 0.6, place: 'garden' });
    game.pushToy({ kind: 'yarn', x: 59, z: 0.6, place: 'garden' });
    expect(inFront(game.focus())).toBe('yarn');
    // A toy that has just been thrown is still in the air.
    game.toys[1].age = 0.5;
    expect(inFront(game.focus())).toBe('ball');
    game.toys[0].x = 61.41;
    expect(inFront(game.focus())).toBe('house');
    put(game, { name: 'Other' });
    expect(inFront(game.focus())).toBe('Other');
    game.cats.pop();
    game.girl.z = -2;
    expect(inFront(game.focus())).toBe('Held');
    expect([game.nearestCat()?.name, game.nearestCat(false)]).toEqual(['Held', null]);
  });

  it('is the nearest thing in the room or shelf in the shop', () => {
    const at = (x: number, z: number) => {
      const game = quiet(x);
      game.girl.z = z;
      return inFront(game.focus());
    };
    expect([at(2002.2, -1.1), at(2002.2, -1.2), at(2003.9, 1.9), at(2004, 1.9), at(2007.4, 0)]).toEqual(['fridge', null, 'cupboard', 'cupboard', 'bowls']);
    expect([at(2017.3, 0), at(2013, 0), at(2048.5, 0)]).toEqual([null, 'table', 'bed']);
    expect([at(3003.5, 0), at(3007.5, 0), at(3012, 0), at(3016.5, 0), at(3020.5, 0), at(3005.5, 0)]).toEqual([
      ...['clothes', 'cats', 'exit', 'kitchen', 'deco'],
      null,
    ]);
  });
});

describe('Enter', () => {
  it('uses the shelves in the shop', () => {
    const at = (x: number) => step(quiet(x), { pet: true });
    expect([3003.5, 3007.5, 3016.5, 3020.5].map(at)).toEqual(['clothes', 'cats', 'kitchen', 'deco'].map((tab) => [{ type: 'openShop', tab }]));
    expect(at(3012)).toEqual([{ type: 'place', place: 'garden' }]);
    expect(at(3005.5)).toEqual([]);
  });

  it('takes the coins out of a cupboard', () => {
    const at = (x: number, more = {}) => {
      const game = quiet(x);
      Object.assign(game.spotCoins, { fridge: 2, wardrobe: 3, bed: 1, ...more });
      const events = step(game, { pet: true });
      return [events, game.money, game.spotCoins.fridge + game.spotCoins.wardrobe];
    };
    expect(at(2002.2)).toEqual([[{ type: 'search', spot: 'fridge', found: 2 }], 2, 3]);
    expect(at(2043)).toEqual([[{ type: 'search', spot: 'wardrobe', found: 3 }, { type: 'openWardrobe' }], 3, 2]);
    expect(at(2002.2, { fridge: 0 })).toEqual([[{ type: 'search', spot: 'fridge', found: 0 }], 0, 3]);
    // Nothing to search: the bed and the bathtub, and no meal on the table.
    expect([at(2048.5), at(2030.5), at(2013)]).toEqual([0, 0, 0].map((money) => [[], money, 5]));
    expect(at(2010.4)).toEqual([[{ type: 'openKitchen' }], 0, 5]);
  });

  it('fills the bowls in the kitchen: milk always, food when she has some', () => {
    const game = quiet(2008);
    const fill = () => [step(game, { pet: true }), game.kitchenBowl('milk').portions, game.kitchenBowl('food').portions, game.wardrobe.supplies.food];
    expect(fill()).toEqual([[{ type: 'bowls', milk: true, food: false, noFood: true }], 2, 0, 0]);
    game.wardrobe.supplies.food = 2;
    game.kitchenBowl('milk').portions = 1;
    expect(fill()).toEqual([[{ type: 'bowls', milk: true, food: true, noFood: false }], 2, 3, 1]);
    game.kitchenBowl('food').portions = 1;
    expect(fill()).toEqual([[{ type: 'bowls', milk: false, food: false, noFood: false }], 2, 1, 1]);
    game.wardrobe.supplies.food = 0;
    expect(fill()).toEqual([[{ type: 'bowls', milk: false, food: false, noFood: false }], 2, 1, 0]);
  });

  it('eats what is on the table, with cutlery if it needs some', () => {
    const game = quiet(2013);
    const eat = (meal: string) => {
      game.meal = meal;
      game.girl.boost = 0;
      return [step(game, { pet: true }), game.meal, game.girl.boost];
    };
    expect(eat('kakao')).toEqual([[{ type: 'meal', recipe: 'kakao', ok: true }], null, 60]);
    expect(eat('spiegelei')).toEqual([[{ type: 'meal', recipe: 'spiegelei', ok: false }], 'spiegelei', 0]);
    game.wardrobe.gear.push('cutlery');
    expect(eat('spiegelei')).toEqual([[{ type: 'meal', recipe: 'spiegelei', ok: true }], null, 60]);
    expect(eat('from an old save')).toEqual([[], null, 0]);
  });
});

describe('cooking', () => {
  it('puts the dish on the table', () => {
    const game = quiet();
    expect([game.cookMeal('nothing'), game.missingFor('nothing')]).toEqual(['unknown', ['unknown']]);
    expect([game.cookMeal('obstteller'), game.missingFor('obstteller'), game.missingFor('spiegelei')]).toEqual(['missing', ['apple'], ['egg', 'pan']]);
    game.wardrobe.pantry.apple = 2;
    expect([game.cookMeal('obstteller'), game.meal, game.wardrobe.pantry.apple]).toEqual(['ok', 'obstteller', 1]);
    expect(game.drainEvents()).toEqual([{ type: 'cooked', recipe: 'obstteller' }]);
    expect([game.cookMeal('obstteller'), game.wardrobe.pantry.apple, game.drainEvents()]).toEqual(['busy', 1, []]);
  });
});

describe('cupboards', () => {
  it('get a coin every 20 seconds, up to three each', () => {
    const game = quiet();
    // Dice 0.5: the third of the four cupboards.
    expect(steps(game, 199)).toEqual([]);
    expect(facts(game.spotCoins, 'fridge', 'cupboard', 'bathCabinet', 'wardrobe', 'bed')).toEqual([1, 1, 1, 1, 0]);
    steps(game, 2);
    expect(facts(game.spotCoins, 'fridge', 'cupboard', 'bathCabinet', 'wardrobe', 'bed')).toEqual([1, 1, 2, 1, 0]);
    steps(game, 201);
    expect(game.spotCoins.bathCabinet).toBe(3);
    // Full: now it is the turn of another one.
    step(game, {}, 20);
    expect(facts(game.spotCoins, 'bathCabinet', 'cupboard')).toEqual([3, 2]);
    for (let i = 0; i < 20; i++) step(game, {}, 20);
    expect(facts(game.spotCoins, 'fridge', 'cupboard', 'bathCabinet', 'wardrobe', 'bed')).toEqual([3, 3, 3, 3, 0]);
  });

  it('get them faster in a pretty house', () => {
    const game = quiet();
    game.wardrobe.deco.push('deco-bild', 'deco-kissen');
    // 30 % faster: after 15.4 instead of 20 seconds.
    step(game, {}, 15.3);
    expect(game.spotCoins.bathCabinet).toBe(1);
    step(game, {}, 0.1);
    expect(game.spotCoins.bathCabinet).toBe(2);
  });
});

describe('coins on the floor', () => {
  it('are collected in passing, but not from far above or below', () => {
    const take = (dx: number, dy = 0.8, dz = 0, place: 'garden' | 'house' = 'garden') => {
      const game = quiet();
      const coin = game.pushCoin({ x: 300 + dx, y: groundY(300) + dy, z: dz, place });
      game.drainEvents();
      const events = step(game, {}, 0);
      expect(events).toEqual(events.length > 0 ? [{ type: 'coin', coin: coin.id }] : []);
      expect([game.money, game.coins.length]).toEqual(events.length > 0 ? [1, 0] : [0, 1]);
      return events.length;
    };
    expect([take(1.09), take(-1.09), take(1.11), take(-1.11)]).toEqual([1, 1, 0, 0]);
    expect([take(0, 0.8, 0.99), take(0, 0.8, -0.99), take(0, 0.8, 1), take(0, 0.8, -1.01)]).toEqual([1, 1, 0, 0]);
    expect([take(0, -0.49), take(0, -0.51), take(0, 2.19), take(0, 2.21)]).toEqual([1, 0, 1, 0]);
    expect(take(0, 0.8, 0, 'house')).toBe(0);
  });

  it('can be several at once', () => {
    const game = quiet();
    for (const x of [300, 310, 300.5]) game.pushCoin({ x, y: groundY(300), z: 0, place: 'garden' });
    game.earn(2.9);
    game.earn(-5);
    step(game);
    expect([game.money, game.coins.map((c) => c.x)]).toEqual([4, [310]]);
  });
});

describe('her arms and the backpack', () => {
  it('N picks up the nearest cat and puts it down in front of her', () => {
    const game = quiet();
    const cat = put(game, { x: 301 });
    expect(step(game, { carry: true })).toEqual([{ type: 'carry', cat: cat.id }]);
    expect([game.girl.carrying, cat.mood, cat.x]).toEqual([cat.id, 'carried', 300]);
    step(game, { left: true });
    expect(facts(cat, 'x', 'z', 'dir')).toEqual([299.4, 0, -1]);
    expect(step(game, { carry: true }, 0)).toEqual([{ type: 'drop', cat: cat.id }]);
    expect(facts(cat, 'x', 'z', 'mood', 'timer')).toEqual([298.5, 0, 'sit', 1.5]);
    expect([cat.y, game.girl.carrying]).toEqual([groundY(298.5), null]);
    game.girl.x = 400;
    expect(step(game, { carry: true })).toEqual([]);
  });

  it('R needs a backpack', () => {
    const game = quiet();
    expect(step(game, { backpack: true })).toEqual([{ type: 'noBackpack' }]);
    game.setBackpack(true);
    expect(game.wardrobe.wearBackpack).toBe(false);
    game.wardrobe.gear.push('backpack');
    game.setBackpack(true);
    expect(game.wardrobe.wearBackpack).toBe(true);
    expect(step(game, { backpack: true })).toEqual([]);
  });

  it('R packs up to three cats and gives the last one back', () => {
    const game = quiet();
    game.wardrobe.gear.push('backpack');
    game.setBackpack(true);
    const cats = [put(game), put(game), put(game), put(game)];
    const pack = (cat: { id: number }) => {
      Object.assign(cat, { mood: 'carried' });
      game.girl.carrying = cat.id;
      return step(game, { backpack: true });
    };
    expect(cats.map(pack)).toEqual([...cats.slice(0, 3).map(({ id }) => [{ type: 'backpackIn', cat: id }]), [{ type: 'backpackFull' }]]);
    expect([game.girl.backpack, game.girl.carrying]).toEqual([[0, 1, 2], 3]);
    expect(cats.map((c) => c.mood)).toEqual(['backpack', 'backpack', 'backpack', 'carried']);
    step(game, { carry: true });
    expect(step(game, { backpack: true })).toEqual([{ type: 'backpackOut', cat: 2 }]);
    expect([game.girl.backpack, game.girl.carrying, cats[2].mood]).toEqual([[0, 1], 2, 'carried']);
  });

  it('lets all cats hop out when it is taken off', () => {
    const game = quiet();
    game.wardrobe.gear.push('backpack');
    game.setBackpack(true);
    const cats = [put(game, { mood: 'backpack' }), put(game, { mood: 'backpack' })];
    game.girl.backpack = [0, 1];
    luck(game, 0, 0.75);
    game.setBackpack(false);
    expect(cats.map((c) => facts(c, 'x', 'mood'))).toEqual([
      [299.9, 'sit'],
      [301.4, 'sit'],
    ]);
    expect([game.girl.backpack, game.wardrobe.wearBackpack]).toEqual([[], false]);
  });
});
