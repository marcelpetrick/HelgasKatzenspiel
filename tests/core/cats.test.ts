// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/** What the cats do, step by step and with exact numbers: hearts, food, toys, hide-and-seek and kittens. */
import { describe, expect, it } from 'vitest';
import { type Cat, Game, heartsPerCoin } from '../../src/core/game';
import { BUSHES, groundY } from '../../src/core/world';
import { facts, luck, put, quiet, step, steps } from '../support/play';

const at = (thing: { x: number; z: number }) => facts(thing, 'x', 'z');

describe('the first cats', () => {
  it('and coins are the same for everybody who starts the game', () => {
    const game = new Game();
    expect(game.cats.map((c) => facts(c, 'id', 'name', 'coat', 'size', 'place', 'x', 'z', 'dir', 'speed', 'timer').join(' '))).toMatchSnapshot();
    expect(game.coins.map((c) => facts(c, 'id', 'place', 'x', 'y', 'z').join(' '))).toMatchSnapshot();
    expect(game.cats.map((c) => c.y)).toEqual(game.cats.map((c) => groundY(c.x)));
    expect(game.cats[0]).toMatchObject({ growth: 1, plump: 0, love: 0, mood: 'sit', cooldown: 0, dz: 0, bowl: null, toy: null, hideAt: null });
  });

  it('come with a girl in the garden, two empty bowls and a coin in every cupboard', () => {
    const game = new Game();
    expect(game.girl).toEqual({
      ...{ x: 46, y: groundY(46), z: -1, vx: 0, vy: 0, vz: 0, onGround: true, facing: 1 },
      ...{ place: 'garden', carrying: null, backpack: [], boost: 0 },
    });
    expect(game.bowls).toEqual([
      { id: 1, kind: 'milk', x: 2008.3, z: -0.6, place: 'house', portions: 0, fixed: true, eater: null },
      { id: 2, kind: 'food', x: 2009.7, z: -0.6, place: 'house', portions: 0, fixed: true, eater: null },
    ]);
    expect(game.spotCoins).toEqual({
      ...{ fridge: 1, cupboard: 1, bowls: 0, stove: 0, table: 0 },
      ...{ exit: 0, bathtub: 0, bathCabinet: 1, wardrobe: 1, bed: 0 },
    });
    expect(facts(game, 'hearts', 'money', 'meal', 'seek', 'magicCooldown', 'featherCooldown')).toEqual([0, 0, null, null, 0, 0]);
  });

  it('get names nobody else has', () => {
    const game = new Game(7, 0);
    for (let i = 0; i < 14; i++) put(game);
    expect(game.cats.map((c) => c.name)).toEqual([
      ...['Mimi', 'Minka', 'Felix', 'Luna', 'Tiger', 'Schnurri', 'Moritz', 'Kitty', 'Flocke', 'Pünktchen', 'Samtpfote', 'Krümel'],
      ...['Katze 13', 'Katze 14'],
    ]);
    game.cats.splice(1, 1);
    const next = game.addCat({ name: '  Frau  Mau ', coat: 'grau', size: 1, growth: 1, x: 5, z: 0, place: 'garden' });
    expect([next.id, next.name, put(game).name]).toEqual([14, 'Frau Mau', 'Minka']);
  });
});

describe('a happy cat', () => {
  it('makes a heart, looks at the girl and needs half a second for the next one', () => {
    const game = quiet();
    const cat = put(game, { x: 301, dir: 1, toy: 5 });
    expect(step(game, { pet: true }, 0)).toEqual([{ type: 'hearts', cat: 0, count: 1 }]);
    expect(facts(cat, 'mood', 'timer', 'dir', 'cooldown', 'love', 'growth', 'toy')).toEqual(['happy', 1.6, -1, 0.5, 1, 1.002, null]);
    expect(step(game, { pet: true }, 0.4)).toEqual([]);
    expect(step(game, { pet: true }, 0.2)).toEqual([]);
    expect(step(game, { pet: true }, 0)).toHaveLength(1);
    expect([game.hearts, cat.love]).toEqual([2, 2]);
    cat.x = 299;
    cat.cooldown = 0;
    step(game, { pet: true }, 0);
    expect(cat.dir).toBe(1);
  });

  it('stays happy for 1.6 seconds, then sits, then walks on', () => {
    const game = quiet();
    const cat = put(game);
    step(game, { pet: true }, 0);
    steps(game, 15);
    expect(cat.mood).toBe('happy');
    step(game);
    expect(facts(cat, 'mood', 'timer', 'toy')).toEqual(['sit', 3, null]);
  });

  it('drops a coin beside itself every few hearts', () => {
    const coin = (chance: number, place: 'garden' | 'shop' = 'garden') => {
      const game = quiet(place === 'garden' ? 300 : 3012);
      // Far enough away that the girl does not collect it at once.
      put(game, { x: game.girl.x + 5, z: 0.5 });
      game.heartsSinceCoin = 2;
      luck(game, chance);
      const [, , spawned] = step(game, { magic: true }, 0);
      expect(spawned).toEqual({ type: 'coinSpawn', coin: game.coins[0].id });
      expect([game.coins.length, game.heartsSinceCoin]).toEqual([1, 0]);
      expect(game.coins[0].y).toBe(groundY(game.coins[0].x) + 0.8);
      return facts(game.coins[0], 'place', 'x', 'z');
    };
    expect(coin(0.5)).toEqual(['garden', 306.95, 0.5]);
    expect(coin(0.4)).toEqual(['garden', 303.2, 0.5]);
    expect(coin(0.5, 'shop')).toEqual(['shop', 3018.95, 0.5]);
  });

  it('drops it faster the happier all cats are', () => {
    expect([0, 59, 60, 249, 250, 9999].map(heartsPerCoin)).toEqual([3, 3, 2, 2, 1, 1]);
    const pet = (hearts: number, since: number) => {
      const game = quiet();
      put(game);
      Object.assign(game, { hearts, heartsSinceCoin: since });
      const types = step(game, { pet: true }, 0).map((e) => (e.type === 'coinFaster' ? e.perCoin : e.type));
      return [...types, game.heartsSinceCoin];
    };
    expect(pet(10, 0)).toEqual(['hearts', 1]);
    expect(pet(59, 0)).toEqual(['hearts', 2, 1]);
    expect(pet(60, 1)).toEqual(['hearts', 'coinSpawn', 0]);
    expect(pet(249, 0)).toEqual(['hearts', 1, 'coinSpawn', 0]);
    expect(pet(249, 1)).toEqual(['hearts', 1, 'coinSpawn', 'coinSpawn', 0]);
  });

  it('puts it in a good place at home, or into a cupboard when all are taken', () => {
    const game = quiet(2020);
    const cat = put(game);
    const next = () => {
      cat.cooldown = 0;
      game.heartsSinceCoin = 2;
      return step(game, { pet: true }, 0).length;
    };
    for (let i = 0; i < 6; i++) expect(next()).toBe(2);
    // Dice 0.5: always the middle one of those still free.
    expect(game.coins.map((c) => facts(c, 'place', 'x', 'y', 'z').join(' '))).toEqual([
      'house 2009.7 0.45 -0.6',
      'house 2008.3 0.45 -0.6',
      'house 2030.5 1.25 0.2',
      'house 2013.6 1.35 0.6',
      'house 2043 0.6 0.8',
      'house 2012.4 1.35 0.6',
    ]);
    expect([next(), game.coins.length, game.spotCoins.bathCabinet]).toEqual([1, 6, 2]);
    // A coin somewhere near is enough to call the place taken, one a step away is not.
    game.coins[0].z = -0.31;
    expect(next()).toBe(1);
    game.coins[0].z = -0.29;
    expect(next()).toBe(2);
  });

  it('is made by magic all around, once every 1.2 seconds', () => {
    const game = quiet();
    const near = [put(game, { x: 306 }), put(game, { x: 296, z: 1 }), put(game, { mood: 'carried' })];
    game.girl.carrying = near[2].id;
    const far = [put(game, { x: 306.01 }), put(game, { place: 'house' }), put(game, { mood: 'hidden' }), put(game, { mood: 'toHide' })];
    const [magic, ...hearts] = step(game, { magic: true }, 0);
    expect(magic).toEqual({ type: 'magic', x: 300, y: groundY(300) });
    expect(hearts.filter((e) => e.type === 'hearts').map((e) => e.cat)).toEqual([0, 1, 2]);
    expect([...near, ...far].map((c) => c.love)).toEqual([1, 1, 1, 0, 0, 0, 0]);
    expect(near[2].mood).toBe('carried');
    expect(game.magicCooldown).toBe(1.2);
    expect(step(game, { magic: true }, 1.1)).toEqual([]);
    expect(step(game, { magic: true }, 0.2).filter((e) => e.type === 'magic')).toHaveLength(1);
  });

  it('leaps after the feather, once every 1.5 seconds', () => {
    const game = quiet();
    const cats = [put(game, { x: 304.5 }), put(game, { x: 304.51 }), put(game, { mood: 'carried' }), put(game, { mood: 'hidden' })];
    game.girl.carrying = 2;
    expect(step(game, { feather: true }, 0)).toEqual([{ type: 'noToy', reason: 'none' }]);
    game.wardrobe.toys.push('feather');
    expect(step(game, { feather: true }, 0)).toEqual([{ type: 'feather' }, { type: 'hearts', cat: 0, count: 1 }]);
    expect([cats.map((c) => c.love), game.featherCooldown]).toEqual([[1, 0, 0, 0], 1.5]);
    expect(step(game, { feather: true }, 1.4)).toEqual([]);
    expect(step(game, { feather: true }, 0.2)[0]).toEqual({ type: 'feather' });
  });

  it('gets a treat from the hand, which also makes it rounder', () => {
    const game = quiet();
    expect(step(game, { treat: true }, 0)).toEqual([]);
    const cat = put(game, { cooldown: 0.4 });
    expect(step(game, { treat: true }, 0)).toEqual([{ type: 'noSupply', supply: 'treat' }]);
    game.wardrobe.supplies.treat = 2;
    expect(step(game, { treat: true }, 0)).toEqual([
      { type: 'feed', cat: 0, supply: 'treat', fromBowl: false },
      { type: 'hearts', cat: 0, count: 2 },
    ]);
    expect(facts(cat, 'plump', 'growth', 'love', 'timer', 'cooldown')).toEqual([0.07, 1.008, 2, 2.56, 0.5]);
    Object.assign(cat, { plump: 0.96, growth: 1.249 });
    step(game, { treat: true }, 0);
    expect([facts(cat, 'plump', 'growth'), game.wardrobe.supplies.treat]).toEqual([[1, 1.25], 0]);
  });
});

describe('kittens', () => {
  /** Four cats, two of them good parents, and one heart missing for a kitten. */
  function family(x = 300): Game {
    const game = quiet(x);
    for (const [i, coat] of ['lila', 'grau', 'rosa', 'gold'].entries()) put(game, { x: x + 1 + 5 * i, coat, love: i < 2 ? 10 : 0, size: 0.8 });
    game.heartsSinceKitten = 29;
    return game;
  }
  const born = (game: Game) => step(game, { pet: true }, 0).find((e) => e.type === 'kitten') ?? null;

  it('are born after 30 hearts, next to the happy cat', () => {
    const game = family();
    game.heartsSinceKitten = 28;
    expect(born(game)).toBeNull();
    game.cats[0].cooldown = 0;
    expect(born(game)).toEqual({ type: 'kitten', cat: 4 });
    expect(facts(game.cats[4], 'coat', 'size', 'growth', 'x', 'z', 'place', 'name')).toEqual(['grau', 0.8, 0.5, 302, 0, 'garden', 'Tiger']);
    expect(game.heartsSinceKitten).toBe(0);
    const other = family();
    luck(other, 0.4);
    born(other);
    expect(facts(other.cats[4], 'coat', 'x')).toEqual(['lila', 300]);
  });

  it('need two parents that love the girl, in the same place, and room', () => {
    const with_ = (change: (game: Game) => void) => {
      const game = family();
      change(game);
      return [born(game) !== null, game.heartsSinceKitten];
    };
    expect(with_((g) => (g.cats[1].love = 9))).toEqual([false, 0]);
    expect(with_((g) => (g.cats[1].growth = 0.99))).toEqual([false, 0]);
    expect(with_((g) => (g.cats[1].place = 'house'))).toEqual([false, 0]);
    expect(with_((g) => g.cats.pop())).toEqual([false, 0]);
    expect(with_((g) => Array.from({ length: 11 }, () => put(g, { x: 350 })))).toEqual([true, 0]);
    expect(with_((g) => Array.from({ length: 12 }, () => put(g, { x: 350 })))).toEqual([false, 0]);
    expect(born(family(3003))).toBeNull();
    expect(born(family(2010))).not.toBeNull();
  });

  it('grow with every heart until they are grown up', () => {
    const game = quiet();
    const cat = put(game, { growth: 0.5 });
    step(game, { pet: true }, 0);
    expect(cat.growth).toBe(0.52);
    Object.assign(cat, { growth: 0.99, cooldown: 0 });
    step(game, { pet: true }, 0);
    expect(cat.growth).toBe(1);
  });
});

describe('a new cat', () => {
  it('costs 100 coins and appears in front of the girl', () => {
    const game = quiet();
    game.earn(99);
    expect(game.buyCat()).toBeNull();
    game.earn(1);
    expect(facts(game.buyCat()!, 'coat', 'size', 'growth', 'place', 'x', 'z')).toEqual(['gruen', 1, 1, 'garden', 301.5, 0]);
    expect([game.money, game.drainEvents()]).toEqual([0, [{ type: 'newCat', cat: 0 }]]);
    const end = quiet(551);
    end.earn(200);
    expect(end.buyCat()!.x).toBe(552);
    end.girl.facing = -1;
    expect(end.buyCat()!.x).toBe(549.5);
  });

  it('waits outside the shop when she is inside', () => {
    const game = quiet(3010);
    game.earn(100);
    expect(facts(game.buyCat()!, 'place', 'x', 'z')).toEqual(['garden', 96, 0]);
  });

  it('can be the sixteenth, but not the seventeenth', () => {
    const game = quiet();
    game.earn(1000);
    for (let i = 0; i < 15; i++) put(game);
    expect([game.buyCat() === null, game.buyCat() === null, game.money]).toEqual([false, true, 900]);
  });

  it('can be changed: name, coat and size, but only to what there is', () => {
    const game = quiet();
    const cat = put(game, { name: 'Mimi' });
    game.restyleCat(0, { name: '  Lotte ', coat: 'lila', size: 1.2 });
    expect(facts(cat, 'name', 'coat', 'size')).toEqual(['Lotte', 'lila', 1.2]);
    game.restyleCat(0, { name: ' ', coat: 'kariert', size: NaN });
    game.restyleCat(0, {});
    game.restyleCat(9, { name: 'Niemand' });
    expect(facts(cat, 'name', 'coat', 'size')).toEqual(['Lotte', 'lila', 1.2]);
    game.restyleCat(0, { size: 9 });
    expect(cat.size).toBe(1.6);
  });
});

describe('strolling', () => {
  it('begins after sitting for a while, in a random direction, and ends again', () => {
    const game = quiet();
    const cat = put(game, { x: 310, timer: 0.05, speed: 2 });
    luck(game, 0.9, 0.25, 0.4, 0.75);
    step(game);
    expect(facts(cat, 'mood', 'timer', 'dir', 'dz', 'x', 'z')).toEqual(['walk', 2.75, -1, 0.3, 309.8, 0.03]);
    expect(cat.y).toBe(groundY(cat.x));
    luck(game, 0.5);
    cat.timer = 0.05;
    step(game);
    expect(facts(cat, 'mood', 'timer', 'x')).toEqual(['sit', 3, 309.8]);
  });

  it('turns around at the ends of the world, at walls and at the edges of the way', () => {
    const walk = (cat: Partial<Cat>) => {
      const game = quiet();
      const added = put(game, { mood: 'walk', speed: 1, dz: 0, dir: 1, ...cat });
      step(game);
      return facts(added, 'dir', 'dz', 'x', 'z');
    };
    expect(walk({ x: 310 })).toEqual([1, 0, 310.1, 0]);
    expect(walk({ x: 551.45 })).toEqual([-1, 0, 551.55, 0]);
    expect(walk({ x: 551.3 })).toEqual([1, 0, 551.4, 0]);
    expect(walk({ x: 2.55, dir: -1 })).toEqual([1, 0, 2.45, 0]);
    expect(walk({ x: 2.7, dir: -1 })).toEqual([-1, 0, 2.6, 0]);
    expect(walk({ x: 53.55, z: 2 })).toEqual([-1, 0, 53.55, 2]);
    expect(walk({ x: 310, z: 2.58, dz: 0.5 })).toEqual([1, -0.5, 310.1, 2.6]);
    expect(walk({ x: 310, z: -3.18, dz: -0.5 })).toEqual([1, 0.5, 310.1, -3.2]);
    expect(walk({ x: 310, z: 0, dz: 0.5 })).toEqual([1, 0.5, 310.1, 0.05]);
  });
});

describe('a bowl', () => {
  it('is put down in front of the girl', () => {
    const game = quiet();
    expect([step(game, { feed: true }), step(game, { milk: true })]).toEqual([[{ type: 'noSupply', supply: 'food' }], [{ type: 'noSupply', supply: 'milk' }]]);
    Object.assign(game.wardrobe.supplies, { food: 1, milk: 1 });
    expect(step(game, { feed: true })).toEqual([{ type: 'bowlPlaced', bowl: game.bowls[2].id }]);
    game.girl.facing = -1;
    step(game, { milk: true });
    expect(game.bowls.slice(2).map((b) => facts(b, 'kind', 'x', 'z', 'place', 'portions', 'fixed', 'eater'))).toEqual([
      ['food', 301.2, -0.2, 'garden', 3, false, null],
      ['milk', 298.8, -0.2, 'garden', 2, false, null],
    ]);
    expect(facts(game.wardrobe.supplies, 'food', 'milk')).toEqual([0, 0]);
  });

  it('makes hungry cats run to it, but only from nearby and not from a game', () => {
    const run = (cat: Partial<Cat>, bowl = {}) => {
      const game = quiet();
      game.pushBowl({ kind: 'food', x: 300, z: 0, place: 'garden', portions: 3, ...bowl });
      const added = put(game, { x: 310, toy: 3, ...cat });
      step(game);
      return facts(added, 'mood', 'x', 'dir', 'toy');
    };
    expect(run({ dir: 1 })).toEqual(['toBowl', 309.5, -1, null]);
    expect(run({ x: 290, dir: -1 })).toEqual(['toBowl', 290.5, 1, null]);
    expect(run({ x: 321.9 })[0]).toBe('toBowl');
    expect(run({ x: 322.1 })[0]).toBe('sit');
    expect(run({}, { portions: 0 })[0]).toBe('sit');
    expect(run({}, { place: 'house' })[0]).toBe('sit');
    expect(run({ mood: 'happy' })[0]).toBe('happy');
    // At home the food is smelled everywhere.
    expect(run({ place: 'house', x: 2050 }, { place: 'house', x: 2005 })[0]).toBe('toBowl');
  });

  it('is the nearest one, seen from the cat', () => {
    const game = quiet();
    for (const x of [300, 306, 315]) game.pushBowl({ kind: 'food', x, z: 0, place: 'garden', portions: 3 });
    const cat = put(game, { x: 310 });
    step(game);
    expect(cat.bowl).toBe(game.bowls[3].id);
  });

  it('feeds one cat at a time; the meal takes 2.5 seconds and makes it big, round and happy', () => {
    const game = quiet();
    const bowl = game.pushBowl({ kind: 'food', x: 310, z: 0, place: 'garden', portions: 2 });
    const cat = put(game, { x: 310.6, z: 0.1, size: 1 });
    expect(step(game)).toEqual([{ type: 'eatStart', cat: 0 }]);
    expect([bowl.eater, ...facts(cat, 'mood', 'timer', 'dir')]).toEqual([0, 'eat', 2.5, -1]);
    expect(steps(game, 24)).toEqual([]);
    expect(steps(game, 2)).toEqual([
      { type: 'feed', cat: 0, supply: 'food', fromBowl: true },
      { type: 'hearts', cat: 0, count: 3 },
      { type: 'coinSpawn', coin: game.coins[0].id },
    ]);
    expect([bowl.portions, bowl.eater, cat.bowl]).toEqual([1, null, null]);
    expect(facts(cat, 'mood', 'plump', 'growth', 'love')).toEqual(['happy', 0.15, 1.016, 3]);
  });

  it('is eaten from the side, big cats need more room, and those from behind do not turn around', () => {
    const go = (cat: Partial<Cat>) => {
      const game = quiet();
      game.pushBowl({ kind: 'food', x: 310, z: 0, place: 'garden', portions: 3 });
      const added = put(game, cat);
      return [step(game).length, ...facts(added, 'mood', 'dir', 'x', 'z')];
    };
    expect(go({ x: 309.1, z: 0.1, size: 1.5, dir: -1 })).toEqual([1, 'eat', 1, 309.1, 0.1]);
    expect(go({ x: 309.1, z: 0.1, size: 0.6, dir: -1 })).toEqual([0, 'toBowl', 1, 309.6, 0.1]);
    expect(go({ x: 310.6, z: 2.1, dir: 1 })).toEqual([0, 'toBowl', 1, 310.6, 1.6]);
  });

  it('is gone when it is empty; in the kitchen it stays and has a coin in it', () => {
    const last = (kind: 'food' | 'milk', fixed: boolean) => {
      const game = quiet(fixed ? 2020 : 300);
      const bowl = fixed ? game.kitchenBowl(kind) : game.pushBowl({ kind, x: 310, z: 0, place: 'garden', portions: 1 });
      bowl.portions = 1;
      const cat = put(game, { x: bowl.x - 0.6, z: bowl.z + 0.1 });
      const events = steps(game, 27).filter((e) => !['eatStart', 'hearts'].includes(e.type));
      return [events.map((e) => e.type), game.bowls.length, cat.plump, game.coins.map((c) => facts(c, 'x', 'y', 'z', 'place'))];
    };
    expect(last('milk', false)).toEqual([['feed', 'bowlGone'], 2, 0.05, []]);
    expect(last('milk', true)).toEqual([['feed', 'coinSpawn'], 2, 0.05, [[2008.3, 0.45, -0.6, 'house']]]);
  });

  it('is waited for politely, or not', () => {
    const wait = (chance: number) => {
      const game = quiet();
      const bowl = game.pushBowl({ kind: 'food', x: 310, z: 0, place: 'garden', portions: 3 });
      const eater = put(game, { x: 309.4, z: 0.1 });
      step(game);
      const other = put(game, { x: 311.4, z: 0.1 });
      luck(game, chance);
      const events = step(game);
      return { game, bowl, eater, other, events };
    };
    const polite = wait(0.5);
    expect([polite.events, polite.other.mood, polite.other.dir]).toEqual([[], 'wait', -1]);
    // When it is free, the waiting cat walks up slowly and eats.
    Object.assign(polite.bowl, { eater: null });
    polite.eater.x = 330;
    polite.eater.mood = 'happy';
    polite.eater.bowl = null;
    step(polite.game);
    expect(facts(polite.other, 'mood', 'x')).toEqual(['wait', 311.2]);

    const rude = wait(0.4);
    expect(rude.events).toEqual([{ type: 'squabble', cat: 1, with: 0 }]);
    expect(facts(rude.other, 'mood', 'timer')).toEqual(['squabble', 1.1]);
    steps(rude.game, 10);
    expect(rude.other.mood).toBe('squabble');
    expect(steps(rude.game, 2)).toEqual([]);
    expect(rude.other.mood).toBe('wait');
  });

  it('is forgotten when it is empty or the cat is petted or picked up', () => {
    const game = quiet();
    const bowl = game.pushBowl({ kind: 'food', x: 301, z: 0, place: 'garden', portions: 3 });
    const cat = put(game, { x: 301.6, z: 0.1 });
    step(game);
    step(game, { pet: true });
    expect([bowl.eater, cat.bowl, cat.mood]).toEqual([null, null, 'happy']);
    Object.assign(cat, { mood: 'sit' });
    step(game);
    expect(bowl.eater).toBe(0);
    step(game, { carry: true });
    expect([bowl.eater, cat.bowl, cat.mood]).toEqual([null, null, 'carried']);
    step(game, { carry: true });
    step(game);
    bowl.portions = 0;
    step(game);
    expect(facts(cat, 'bowl', 'mood', 'timer')).toEqual([null, 'sit', 1.5]);
  });

  it('is reached around the wall of a house', () => {
    const game = quiet();
    game.pushBowl({ kind: 'food', x: 60, z: 0, place: 'garden', portions: 3 });
    const cat = put(game, { x: 53.5, z: 2 });
    step(game);
    // The wall is in the way, so it comes forward first.
    expect(at(cat)).toEqual([53.5, 1.347]);
    steps(game, 16);
    expect(cat.x).toBeGreaterThan(55);
  });
});

describe('a toy', () => {
  it.each([
    ['yarn', 10, 9.6, 0],
    ['ball', 13, 12.84, 0],
    ['mouse', 8, 7.7, 4],
  ] as const)('%s is thrown and rolls', (kind, speed, after, dashes) => {
    const game = quiet();
    game.wardrobe.toys.push(kind);
    game.girl.z = 0.5;
    const events = step(game, { toy: true }, 0);
    const [toy] = game.toys;
    expect(events).toEqual([{ type: 'toyThrow', toy: toy.id }]);
    expect(facts(toy, 'kind', 'x', 'z', 'place', 'vx', 'spin', 'age', 'dashes', 'fans')).toEqual([kind, 300.8, 0.5, 'garden', speed, 0, 0, dashes, []]);
    expect(toy.y).toBe(groundY(toy.x) + 0.25);
    step(game);
    expect(facts(toy, 'vx', 'x', 'spin', 'age')).toEqual([after, Math.round((300.8 + after / 10) * 1000) / 1000, Math.round(after * 400) / 1000, 0.1]);
    expect(toy.y).toBe(groundY(toy.x) + 0.25);
    steps(game, 90);
    expect(toy.vx).toBe(0);
  });

  it('flies the way she looks, and all of them take turns', () => {
    const game = quiet();
    expect(step(game, { toy: true })).toEqual([{ type: 'noToy', reason: 'none' }]);
    game.wardrobe.toys.push('mouse', 'ball', 'yarn', 'feather');
    game.girl.facing = -1;
    for (let i = 0; i < 3; i++) step(game, { toy: true }, 0);
    // Always the next one of those still in her hand.
    expect(game.toys.map((t) => facts(t, 'kind', 'x', 'vx'))).toEqual([
      ['yarn', 299.2, -10],
      ['mouse', 299.2, -8],
      ['ball', 299.2, -13],
    ]);
    expect(step(game, { toy: true })).toEqual([{ type: 'noToy', reason: 'lying' }]);
  });

  it('bounces off the end of the world and off walls', () => {
    const roll = (x: number, z: number, vx: number) => {
      const game = quiet();
      const toy = game.pushToy({ kind: 'yarn', x, z, place: 'garden' });
      toy.vx = vx;
      step(game);
      return facts(toy, 'x', 'vx');
    };
    expect(roll(551.5, 0, 8.4)).toEqual([552, -4]);
    expect(roll(2.5, 0, -8.4)).toEqual([2, 4]);
    expect(roll(53.5, 2, 8.4)).toEqual([53.5, -4]);
    expect(roll(310, 0, 8.4)).toEqual([310.8, 8]);
  });

  it('is picked up with Enter, and the game is over for the cat that had it', () => {
    const game = quiet();
    const [toy, other] = [game.pushToy({ kind: 'yarn', x: 301, z: 0, place: 'garden' }), game.pushToy({ kind: 'ball', x: 340, z: 0, place: 'garden' })];
    expect(facts(toy, 'vx', 'spin', 'age', 'dashes', 'fans')).toEqual([0, 0, 10, 0, []]);
    const cats = [put(game, { x: 306, mood: 'play', toy: toy.id }), put(game, { x: 342, mood: 'play', toy: other.id })];
    expect(step(game, { pet: true })).toEqual([{ type: 'toyPickup', toy: toy.id }]);
    expect([game.toys, cats.map((c) => c.toy), cats[0].mood]).toEqual([[other], [null, other.id], 'sit']);
  });

  it('is chased by every cat nearby, which is happy once for each throw', () => {
    const game = quiet();
    const toy = game.pushToy({ kind: 'yarn', x: 310, z: 0, place: 'garden' });
    toy.age = 0;
    const [near, far, busy] = [put(game, { x: 324, plump: 0.5 }), put(game, { x: 324.01 }), put(game, { x: 312, mood: 'happy' })];
    step(game);
    expect([near, far, busy].map((c) => facts(c, 'mood', 'x'))).toEqual([
      ['play', 323.6],
      ['sit', 324.01],
      ['happy', 312],
    ]);
    game.cats.splice(1);
    Object.assign(near, { x: 310.6, z: 0 });
    expect(step(game)).toEqual([{ type: 'hearts', cat: 0, count: 1 }]);
    // It bats the toy away and gets a little slimmer.
    expect([toy.vx, toy.fans, ...facts(near, 'mood', 'plump')]).toEqual([-3, [0], 'happy', 0.484]);
    Object.assign(near, { mood: 'sit', cooldown: 0, x: toy.x + 0.6 });
    expect(step(game)).toEqual([]);
    toy.age = 10;
    near.mood = 'play';
    step(game);
    expect(facts(near, 'mood', 'timer')).toEqual(['sit', 0.9]);
  });

  it.each([
    [298, -5.7],
    [302, 5.7],
  ])('mouse runs away from a cat at x = %i, but only four times', (x, speed) => {
    const game = quiet();
    const mouse = game.pushToy({ kind: 'mouse', x: 300, z: 0, place: 'garden' });
    Object.assign(mouse, { dashes: 4, age: 1 });
    put(game, { x, z: 0, mood: 'play', toy: mouse.id });
    step(game);
    expect([Math.round(-mouse.vx * 100) / 100, mouse.dashes]).toEqual([speed, 3]);
    // Still running: no need for another dash.
    step(game);
    expect(mouse.dashes).toBe(3);
    Object.assign(mouse, { x: 300, vx: 1.9, dashes: 0 });
    step(game);
    expect(Math.abs(mouse.vx)).toBeLessThan(2);
    // A cat 2.2 away is no danger yet, and one that only sits there never is.
    Object.assign(mouse, { x: 300, vx: 0, dashes: 1 });
    Object.assign(game.cats[0], { x: 302.21, z: 0 });
    step(game, {}, 0);
    Object.assign(game.cats[0], { x: 301, mood: 'happy' });
    step(game, {}, 0);
    expect(mouse.dashes).toBe(1);
  });

  it('lying around may start a game with a cat that is bored', () => {
    const play = (chance: number, x: number) => {
      const game = quiet();
      const toy = game.pushToy({ kind: 'yarn', x: 310, z: 0, place: 'garden' });
      const cat = put(game, { x, timer: 0.05 });
      luck(game, chance);
      step(game);
      expect(cat.toy).toBe(cat.mood === 'play' ? toy.id : null);
      return facts(cat, 'mood', 'timer');
    };
    expect(play(0.3, 317.9)).toEqual(['play', 3.9]);
    expect(play(0.35, 317.9)[0]).toBe('walk');
    expect(play(0.3, 318)[0]).toBe('walk');
  });

  it('gets boring after a while', () => {
    const game = quiet();
    const toy = game.pushToy({ kind: 'yarn', x: 310, z: 0, place: 'garden' });
    const cat = put(game, { x: 316, mood: 'play', toy: toy.id, timer: 0.15 });
    step(game);
    expect(facts(cat, 'mood', 'timer', 'x')).toEqual(['play', 0.05, 315.6]);
    step(game);
    expect(facts(cat, 'mood', 'timer', 'x', 'toy')).toEqual(['sit', 1.5, 315.6, null]);
  });
});

describe('hide-and-seek', () => {
  it('begins with a run to the bushes, each cat to its own, not too near', () => {
    const game = quiet(134);
    const cats = [put(game, { toy: 4 }), put(game), put(game), put(game, { place: 'house', x: 2010 })];
    expect(step(game, { seek: true }, 0)).toEqual([{ type: 'seekStart', cats: 3 }]);
    expect(game.seek).toEqual({ phase: 'count', timer: 3, cats: [0, 1, 2], found: [] });
    const spots = cats.slice(0, 3).map((c) => c.hideAt!.x);
    expect(spots).toMatchInlineSnapshot(`
      [
        8,
        393,
        36,
      ]
    `);
    expect(new Set(spots).size).toBe(3);
    expect(spots.every((x) => Math.abs(x - 134) >= 10 && BUSHES.some((b) => b.x === x))).toBe(true);
    expect(cats.map((c) => c.mood)).toEqual(['toHide', 'toHide', 'toHide', 'sit']);
    expect(cats[0].toy).toBeNull();
    cats[0].hideAt = { x: 139, z: 3 };
    step(game);
    // Five metres away, twelve a second.
    expect(at(cats[0])).toEqual([135.96, 0.72]);
  });

  it('goes on after three seconds, when everybody is hidden', () => {
    const game = quiet(134);
    const cat = put(game);
    step(game, { seek: true }, 0);
    cat.hideAt = { x: 300, z: -2 };
    expect(step(game, {}, 2.9)).toEqual([]);
    expect(step(game, {}, 0.2)).toEqual([{ type: 'seekGo' }]);
    expect([game.seek!.phase, ...facts(cat, 'mood', 'x', 'z')]).toEqual(['seek', 'hidden', 300, -2]);
    expect(cat.y).toBe(groundY(300));
    expect(step(game)).toEqual([]);
    expect(at(cat)).toEqual([300, -2]);
  });

  it('is won when all are found, for two coins each', () => {
    const game = quiet(134);
    const cats = [put(game), put(game)];
    step(game, { seek: true }, 0);
    cats[0].hideAt = { x: 300, z: -2 };
    cats[1].hideAt = { x: 330, z: -2 };
    step(game, {}, 3);
    const look = (x: number, z = 0) => {
      Object.assign(game.girl, { x, z });
      return step(game, {}, 0);
    };
    expect([look(298.09), look(301.91), look(300, 1)]).toEqual([[], [], []]);
    expect(look(298.11)).toEqual([
      { type: 'hearts', cat: 0, count: 2 },
      { type: 'found', cat: 0, left: 1 },
    ]);
    expect(facts(cats[0], 'mood', 'hideAt', 'love')).toEqual(['happy', null, 2]);
    expect(look(330, 0.9).slice(-2)).toEqual([
      { type: 'found', cat: 1, left: 0 },
      { type: 'seekDone', coins: 4 },
    ]);
    expect([game.seek, game.money]).toEqual([null, 4]);
  });

  it('can be stopped, and needs cats and a girl in the garden', () => {
    const game = quiet(134);
    expect(step(game, { seek: true })).toEqual([{ type: 'seekNoCats' }]);
    const cat = put(game);
    put(game, { mood: 'carried' });
    game.girl.carrying = 1;
    step(game, { seek: true }, 0);
    expect(game.seek!.cats).toEqual([0]);
    expect(step(game, { seek: true }, 0)).toEqual([{ type: 'seekStop' }]);
    expect([game.seek, ...facts(cat, 'mood', 'timer', 'hideAt')]).toEqual([null, 'sit', 1, null]);
    game.girl.place = 'house';
    expect(step(game, { seek: true })).toEqual([{ type: 'seekNoCats' }]);
  });
});
