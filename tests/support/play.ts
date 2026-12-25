// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/** Small games for the rules: only what a test puts there, and chance is what the test says it is. */
import { type Cat, Game, type GameEvent, type Input } from '../../src/core/game';
import { groundY } from '../../src/core/world';

const NOTHING: Input = { left: false, right: false, jump: false, fly: false, pet: false, magic: false };

/** From now on every throw of the dice gives these numbers, the last one again and again. */
export function luck(game: Game, ...numbers: number[]): void {
  let next = 0;
  Object.assign(game, { rng: () => numbers[Math.min(next++, numbers.length - 1)] });
}

/** A game without cats and coins; the girl stands at x, in the middle of the way. */
export function quiet(x = 300, chance = 0.5): Game {
  const game = new Game(7, 0);
  luck(game, chance);
  game.coins.length = 0;
  Object.assign(game.girl, { x, y: groundY(x), z: 0, place: x < 1000 ? 'garden' : x < 2500 ? 'house' : 'shop' });
  game.drainEvents();
  return game;
}

/** Put a cat somewhere, sitting there for a long time unless something happens. */
export function put(game: Game, cat: Partial<Cat> = {}): Cat {
  const { x = game.girl.x + 1, z = game.girl.z, place = game.girl.place } = cat;
  const added = game.addCat({ coat: 'grau', size: 1, growth: 1, x, z, place });
  return Object.assign(added, { timer: 1000, ...cat });
}

/** Let one tenth of a second pass (or another time) and tell what happened. */
export function step(game: Game, input: Partial<Input> = {}, dt = 0.1): GameEvent[] {
  game.step(dt, { ...NOTHING, ...input });
  return game.drainEvents();
}

/** Let several steps pass and tell everything that happened. */
export function steps(game: Game, count: number, input: Partial<Input> = {}, dt = 0.1): GameEvent[] {
  return Array.from({ length: count }, () => step(game, input, dt)).flat();
}

/** A number without the last digits, which nobody can calculate by hand. */
export const round = (value: number): number => Math.round(value * 1000) / 1000;

/** Some properties of something, with rounded numbers. */
export function facts<T extends object>(thing: T, ...keys: (keyof T)[]): unknown[] {
  return keys.map((key) => {
    const value: unknown = thing[key];
    return typeof value === 'number' ? round(value) : value;
  });
}
