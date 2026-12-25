// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GlowLayer } from '@babylonjs/core/Layers/glowLayer';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { short } from '../support/canvas';
import { all, look, newScene, only, palette, xyz } from '../support/stage';
import { Effects } from '../../src/render/effects';

let scene: Scene;
let effects: Effects;
let glowing: Mesh[];
const at = new Vector3(10, 5, 1);

function newEffects(): Effects {
  glowing = [];
  return new Effects(scene, { addIncludedOnlyMesh: (m: Mesh) => glowing.push(m) } as unknown as GlowLayer);
}

beforeEach(() => {
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  scene = newScene();
  effects = newEffects();
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Let `values` be the next random numbers, again and again. */
function luck(...values: number[]): void {
  let i = 0;
  vi.mocked(Math.random).mockImplementation(() => values[i++ % values.length]);
}

/** Every flying piece: what it is, where it is and how big. */
const pieces = () => all(scene, 'p').map((p) => `${(p as InstancedMesh).sourceMesh.name} ${xyz(p.position)} size ${short(p.scaling.x)}`);

it('keeps invisible models of everything that can fly around, and only bright things glow', () => {
  expect(look(scene.rootNodes)).toMatchSnapshot();
  expect(palette(scene)).toMatchSnapshot();
  expect(glowing.map((m) => m.name)).toEqual(['heart', 'star0', 'star1', 'star2', 'star3', 'star4', 'coin']);
});

describe('flying pieces', () => {
  it('are hearts over a happy cat, more of them for more love', () => {
    effects.hearts(at);
    expect(pieces()).toEqual(Array(5).fill('heart 10 5.15 0.2 size 0.01'));
    effects.hearts(at, 3);
    expect(pieces()).toHaveLength(5 + 9);
    expect(all(scene, 'p')[0].billboardMode).toBe(7);
  });

  it('spread around the cat and rise, wobbling, at their own speed', () => {
    luck(1, 1, 1, 1, 1, 1, 1);
    effects.hearts(at, 0);
    expect(pieces()[0]).toBe('heart 10.4 5.3 0.2 size 0.01');
    effects.update(0.1);
    // 0.4 to the side and 2.8 up each second, and the wobble is different for each.
    expect(pieces()).toEqual([
      `heart ${short(10.44 + Math.sin(0.7) * 0.06)} 5.58 0.2 size ${short(((0.7 * 0.6) / 1.8) * (1 + Math.sin(0.9) * 0.06))}`,
      `heart ${short(10.44 + Math.sin(1.7) * 0.06)} 5.58 0.2 size ${short(((0.7 * 0.6) / 1.8) * (1 + Math.sin(0.9) * 0.06))}`,
      `heart ${short(10.44 + Math.sin(2.7) * 0.06)} 5.58 0.2 size ${short(((0.7 * 0.6) / 1.8) * (1 + Math.sin(0.9) * 0.06))}`,
    ]);
    expect(short(all(scene, 'p')[0].rotation.z)).toBe(0.2);
    luck(0);
    effects.update(10);
    effects.hearts(at, 0);
    expect(pieces()[0]).toBe('heart 9.6 5 0.2 size 0.01');
    effects.update(0.1);
    expect(pieces()[0]).toBe(`heart ${short(9.56 + Math.sin(0.7) * 0.06)} 5.16 0.2 size ${short(((0.45 * 0.6) / 1.3) * (1 + Math.sin(0.9) * 0.06))}`);
    expect(short(all(scene, 'p')[0].rotation.z)).toBe(-0.2);
  });

  it('are grey clouds in a ring when two cats squabble', () => {
    effects.puff(at);
    expect(pieces()).toEqual(Array(8).fill('dust 10 4.4 0.4 size 0.01'));
    effects.update(0.1);
    expect(pieces()).toMatchInlineSnapshot(`
      [
        "dust 10.135 4.445 0.4 size 0.413",
        "dust 10.095 4.509 0.4 size 0.413",
        "dust 10 4.535 0.4 size 0.413",
        "dust 9.905 4.509 0.4 size 0.413",
        "dust 9.865 4.445 0.4 size 0.413",
        "dust 9.905 4.381 0.4 size 0.413",
        "dust 10 4.355 0.4 size 0.413",
        "dust 10.095 4.381 0.4 size 0.413",
      ]
    `);
  });

  it('are 26 stars in five colours bursting out of the wand', () => {
    effects.magic(at);
    expect(pieces().map((p) => p.split(' ')[0])).toEqual(Array.from({ length: 26 }, (_, i) => `star${i % 5}`));
    expect(pieces()[0]).toBe('star0 10 5 0.5 size 0.01');
    effects.update(0.1);
    // They fly 4.5 units a second and slow down.
    expect(pieces().filter((_, i) => i % 6 === 0)).toMatchInlineSnapshot(`
      [
        "star0 10.338 5 0.5 size 0.235",
        "star1 10.041 5.335 0.5 size 0.235",
        "star2 9.672 5.081 0.5 size 0.235",
        "star3 9.88 4.684 0.5 size 0.235",
        "star4 10.299 4.843 0.5 size 0.235",
      ]
    `);
    luck(1, 0.5);
    effects.update(10);
    effects.magic(at);
    effects.update(0.1);
    expect(pieces()[0]).toBe('star0 10.45 5 0.5 size 0.313');
  });

  it('are single sparkles behind her while she flies', () => {
    effects.trail(at);
    expect(pieces()).toEqual(['star2 10 5 0.7 size 0.01']);
    luck(0.99, 1, 1, 1, 1);
    effects.trail(at);
    expect(pieces()[1]).toBe('star4 10.3 5.2 0.7 size 0.01');
    effects.update(0.1);
    expect(pieces()).toEqual(['star2 10 4.955 0.7 size 0.236', 'star4 10.3 5.155 0.7 size 0.3']);
  });

  it('pop in, hold, shrink away and are gone', () => {
    effects.puff(at);
    const size = (dt: number) => {
      effects.update(dt);
      return pieces().length === 0 ? 'gone' : short(all(scene, 'p')[0].scaling.x);
    };
    // They live 0.8 s: full size after a sixth, smaller again after 70%.
    expect([size(0.08), size(0.08), size(0.36), size(0.16), size(0.08)]).toEqual([0.33, 0.55, 0.55, 0.275, 0.092]);
    expect(size(0.03)).toBe(0.023);
    expect(size(0.02)).toBe('gone');
    expect(scene.meshes).toHaveLength(10);
    effects.puff(at);
    expect(size(0.8)).toBe('gone');
  });
});

describe('food', () => {
  it('appears in front of the cat, a bowl or a little fish', () => {
    effects.feed(1, 2, 3, false);
    effects.feed(4, 5, 6, true);
    expect(all(scene, 'bowlNode').map((n) => xyz(n.position))).toEqual(['1 2 2.3', '4 5 5.3']);
    const bowls = all(scene, 'bowl') as InstancedMesh[];
    expect(bowls.map((b) => [b.sourceMesh.name, short(b.rotation.z), b.parent])).toEqual([
      ['dish_merged', 0, all(scene, 'bowlNode')[0]],
      ['fishBody_merged', 0.2, all(scene, 'bowlNode')[1]],
    ]);
  });

  it('pops up, stays three seconds and shrinks away', () => {
    effects.feed(1, 2, 3, false);
    const size = (dt: number) => {
      effects.update(dt);
      return all(scene, 'bowlNode').length === 0 ? 'gone' : short(only(scene, 'bowlNode').scaling.x);
    };
    expect([size(0.1), size(0.1), size(2.3), size(0.2), size(0.29)]).toEqual([0.5, 1, 1, 0.75, 0.025]);
    expect(size(0.02)).toBe('gone');
    expect(all(scene, 'bowl')).toEqual([]);
  });

  it('is still shown when Babylon cannot join the parts of the model', () => {
    vi.spyOn(Mesh, 'MergeMeshes').mockReturnValue(null);
    scene = newScene();
    effects = newEffects();
    effects.feed(1, 0, 0, false);
    effects.feed(2, 0, 0, true);
    expect((all(scene, 'bowl') as InstancedMesh[]).map((b) => b.sourceMesh.name)).toEqual(['dish', 'fishBody']);
    expect([only(scene, 'dish'), only(scene, 'fishBody')].map((m) => (m as Mesh).isVisible)).toEqual([false, false]);
  });
});

describe('coins', () => {
  const coin = () => {
    const n = only(scene, 'coinNode');
    return `${xyz(n.position)} turned ${short(n.rotation.y)} size ${short(n.scaling.x)}`;
  };

  it('stand upright, pop in, then turn and float up and down', () => {
    effects.addCoin(7, 1, 2, 3);
    expect(xyz(only(scene, 'coin7').rotation)).toBe('1.571 0 0');
    expect(only(scene, 'coin7').parent).toBe(only(scene, 'coinNode'));
    const seen = [0.1, 0.1, 0.1, 1].map((dt) => {
      effects.update(dt);
      return coin();
    });
    expect(seen).toMatchInlineSnapshot(`
      [
        "1 2.007 3 turned 0.28 size 0.568",
        "1 2.022 3 turned 0.56 size 0.992",
        "1 2.041 3 turned 0.84 size 1.06",
        "1 1.869 3 turned 3.64 size 1",
      ]
    `);
  });

  it('jump up and burst into eight stars when she takes them', () => {
    effects.addCoin(7, 1, 2, 3);
    effects.addCoin(8, 5, 5, 5);
    effects.collectCoin(7);
    expect(pieces()).toEqual(Array(8).fill('star0 1 2 3 size 0.01'));
    // Only once, and only coins that are there.
    effects.collectCoin(7);
    effects.collectCoin(99);
    expect(pieces()).toHaveLength(8);
    effects.update(0.1);
    const [taken, other] = all(scene, 'coinNode');
    expect([xyz(taken.position), short(taken.rotation.y), short(taken.scaling.x)]).toEqual(['1 2.5 3', 1.4, 0.75]);
    expect(short(other.rotation.y)).toBe(0.28);
    expect(pieces().slice(0, 3)).toEqual(['star0 1.188 2 3 size 0.22', 'star0 1.133 2.133 3 size 0.22', 'star0 1 2.188 3 size 0.22']);
    effects.update(0.29);
    expect(all(scene, 'coinNode')).toHaveLength(2);
    expect(short(all(scene, 'coinNode')[0].scaling.x)).toBe(0.025);
    const gone = vi.spyOn(taken, 'dispose');
    effects.update(0.02);
    effects.update(0.001);
    expect(gone).toHaveBeenCalledOnce();
    expect(xyz(only(scene, 'coinNode').position)).toMatch(/^5 5\.\d+ 5$/);
    expect(all(scene, 'coin7')).toEqual([]);
  });
});
