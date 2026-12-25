// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { beforeEach, describe, expect, it } from 'vitest';
import type { Scene } from '@babylonjs/core/scene';
import { short } from '../support/canvas';
import { all, look, newScene, only, palette, Shadows, xyz } from '../support/stage';
import type { Game, GroundToy } from '../../src/core/game';
import { Props } from '../../src/render/props';

let scene: Scene;
let shadows: Shadows;
let props: Props;

beforeEach(() => {
  scene = newScene();
  shadows = new Shadows();
  props = new Props(scene, shadows.add);
});

type Bowl = Game['bowls'][number];
const toy = (id: number, kind: GroundToy['kind'], more: Partial<GroundToy> = {}) =>
  ({ ...{ id, kind, x: 5, y: 1, z: 2, vx: 0, spin: 0 }, ...more }) as GroundToy;
const bowl = (id: number, kind: Bowl['kind'], portions: number, more: Partial<Bowl> = {}) =>
  ({ ...{ id, kind, x: 60, z: 1, portions, fixed: false }, ...more }) as Bowl;

function sync(dt: number, things: { toys?: GroundToy[]; bowls?: Bowl[] }): void {
  props.sync({ toys: [], bowls: [], ...things } as unknown as Game, dt);
}

it('builds a ball of wool, a ball with a bell, a mouse and two kinds of bowls', () => {
  sync(1, { toys: [toy(1, 'yarn'), toy(2, 'ball'), toy(3, 'mouse')], bowls: [bowl(4, 'food', 3), bowl(5, 'milk', 2)] });
  expect(look(scene.rootNodes, shadows)).toMatchSnapshot();
  expect(palette(scene)).toMatchSnapshot();
});

describe('toys', () => {
  it('follow the game: rolling, or running to where they point', () => {
    sync(0, { toys: [toy(1, 'yarn', { spin: 0.5 }), toy(2, 'mouse', { vx: -1, spin: 0.5 }), toy(3, 'mouse', { vx: 1 })] });
    const pose = (id: number) => `${xyz(only(scene, `toy${id}`).position)} turned ${xyz(only(scene, `toy${id}`).rotation)}`;
    expect([1, 2, 3].map(pose)).toEqual(['5 1 1.7 turned 0 0 -0.5', '5 1 1.7 turned 0 3.142 0', '5 1 1.7 turned 0 0 0']);
    const before = only(scene, 'toy1');
    sync(0, { toys: [toy(1, 'yarn', { x: 6, y: 0, z: 0, spin: 1 }), toy(2, 'mouse', { vx: 0 })] });
    expect(only(scene, 'toy1')).toBe(before);
    expect([1, 2].map(pose)).toEqual(['6 0 -0.3 turned 0 0 -1', '5 1 1.7 turned 0 0 0']);
    expect(all(scene, 'toy3')).toEqual([]);
  });

  it('vanish when somebody picks them up, but can come back in the same colours', () => {
    sync(0, { toys: [toy(1, 'yarn')] });
    sync(0, {});
    expect([scene.meshes.length, scene.transformNodes.length]).toEqual([0, 0]);
    expect(palette(scene)).toHaveLength(10);
    sync(0, { toys: [toy(1, 'yarn')] });
    expect(only(scene, 'yarn').getScene().getMaterialByName('yarnMat')).not.toBeNull();
    expect(scene.meshes).toHaveLength(4);
  });
});

describe('bowls', () => {
  it('pop onto the ground with a little bounce', () => {
    const sizes = [0.1, 0.1, 0.05, 0.05, 1].map((dt) => {
      sync(dt, { bowls: [bowl(1, 'food', 3)] });
      return short(only(scene, 'bowl1').scaling.x);
    });
    expect(sizes).toEqual([0.65, 1.15, 1.075, 1, 1]);
    // The ground there is a little below zero.
    expect(xyz(only(scene, 'bowl1').position)).toBe('60 -0.825 1');
  });

  it('get emptier with every portion', () => {
    const level = (kind: Bowl['kind'], portions: number) => {
      sync(0, { bowls: [bowl(1, kind, portions)] });
      return short(only(scene, 'groundFill').position.y);
    };
    expect([3, 2, 1, 0].map((n) => level('food', n))).toEqual([0.24, 0.2, 0.16, 0.12]);
    sync(0, {});
    expect([2, 1, 0].map((n) => level('milk', n))).toEqual([0.24, 0.18, 0.12]);
  });

  it('are not mixed up with a toy of the same number', () => {
    sync(0, { toys: [toy(1, 'ball')], bowls: [bowl(1, 'food', 3)] });
    sync(0, { toys: [toy(1, 'ball')] });
    expect(all(scene, 'groundBowl')).toEqual([]);
    expect(all(scene, 'ball')).toHaveLength(1);
  });

  it('vanish when they are gone, and the bowls in the kitchen are none of them', () => {
    sync(0, { bowls: [bowl(1, 'food', 3), bowl(2, 'milk', 2, { fixed: true })] });
    expect(all(scene, 'bowl2')).toEqual([]);
    expect(all(scene, 'groundBowl')).toHaveLength(1);
    sync(0, { bowls: [bowl(1, 'food', 3, { fixed: true })] });
    expect([scene.meshes.length, scene.transformNodes.length]).toEqual([0, 0]);
  });
});
