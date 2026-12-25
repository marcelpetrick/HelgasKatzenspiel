// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/**
 * What is drawn in one frame of the whole, real world. Leaving out what nobody can see keeps the game fast; these
 * tests compare the short lists with a plain check of everything, so nothing that can be seen is ever missing.
 */
import '../support/canvas';
import '../support/quiet';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { Frustum } from '@babylonjs/core/Maths/math.frustum';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Game } from '../../src/core/game';
import { bounds, groundY, type Place } from '../../src/core/world';
import { World } from '../../src/render/world';

let engine: NullEngine;
let game: Game;
let world: World;
/** The meshes that went into the shadow map in the last frame. */
let casting: readonly AbstractMesh[] = [];

beforeAll(() => {
  engine = new NullEngine();
  game = new Game(7, 6);
  world = new World(engine, game);
  const map = shadows().getShadowMap()!;
  const choose = map.getCustomRenderList;
  map.getCustomRenderList = (...args) => (casting = [...(choose?.(...args) ?? casters())]);
});

afterAll(() => {
  engine.dispose();
});

/** Both ends of the world, the three houses, the wood, the beach, high up in the air, and the rooms. */
const PLACES: readonly [name: string, place: Place, x: number, y: number][] = [
  ['the left end', 'garden', bounds('garden').minX, 0],
  ['the school', 'garden', 22, 0],
  ['the shop', 'garden', 96, 0],
  ['the meadow', 'garden', 240, 0],
  ['the wood', 'garden', 385, 0],
  ['the air over the wood', 'garden', 400, 9],
  ['the beach', 'garden', 515, 0],
  ['the right end', 'garden', bounds('garden').maxX, 0],
  ['the kitchen', 'house', 2006, 0],
  ['the bedroom', 'house', 2045, 0],
  ['the cat shop', 'shop', 3012, 0],
];

/** Puts the girl there, with some cats around her, and draws a frame. */
function visit(place: Place, x: number, y: number): void {
  Object.assign(game.girl, { place, x, y, z: 0, facing: 1 });
  game.cats.forEach((cat, i) => Object.assign(cat, { place, x: x - 6 + i * 2.5, y, z: 1, mood: 'sit' }));
  world.update(1, false);
  world.render();
}

/** All corners of a mesh in the world, computed afresh. */
function* corners(mesh: AbstractMesh): Generator<Vector3> {
  const matrix = mesh.computeWorldMatrix(true);
  const at = mesh.getVerticesData('position')!;
  const corner = new Vector3();
  for (let i = 0; i < at.length; i += 3) yield Vector3.TransformCoordinatesFromFloatsToRef(at[i], at[i + 1], at[i + 2], matrix, corner);
}

const shadows = () => (world.scene.getLightByName('sun') as DirectionalLight).getShadowGenerator()!;
const casters = () => shadows().getShadowMap()!.renderList!;
/** Every caster with a corner inside the shadow map, by a plain look at all of them. */
function reachingTheMap(): AbstractMesh[] {
  const sun = shadows().getTransformMatrix();
  const p = new Vector3();
  return casters().filter((mesh) => {
    for (const corner of corners(mesh)) {
      Vector3.TransformCoordinatesToRef(corner, sun, p);
      if (Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) <= 1) return true;
    }
    return false;
  });
}

const names = (meshes: Iterable<AbstractMesh>) => [...meshes].map((m) => `${m.name} ${m.uniqueId}`);

describe('shadows', () => {
  /** Nothing that reaches the map is missing, and hardly anything else is drawn. */
  function expectShortList(): void {
    const needed = reachingTheMap();
    const drawn = new Set(casting);
    expect(names(needed.filter((mesh) => !drawn.has(mesh)))).toEqual([]);
    expect(needed.length).toBeGreaterThan(40);
    expect(drawn.size - needed.length).toBeLessThan(25);
    expect(drawn.size).toBe(casting.length);
    // There are hundreds of trees, bushes and houses, and most of them are far away.
    expect(casters().length).toBeGreaterThan(750);
    expect(drawn.size).toBeLessThan(250);
  }

  it.each(PLACES)('at %s come from everything that reaches the shadow map, and from little else', (_, place, x, y) => {
    visit(place, x, y);
    expectShortList();
    // The girl and her cats have a shadow everywhere, and so has the cat that keeps the shop.
    const own = casting.map((mesh) => mesh.name);
    expect(own.filter((name) => name === 'catTorso')).toHaveLength(game.cats.length + (place === 'shop' ? 1 : 0));
    expect(own).toContain('torso');
  });

  it('follow the girl and the sun in the same frame', () => {
    visit('garden', 385, 0);
    for (let i = 0; i < 4; i++) {
      const before = new Set(casting);
      game.girl.x += 25;
      world.update(0.2, false);
      world.render();
      expectShortList();
      expect(casting.some((mesh) => !before.has(mesh))).toBe(true);
    }
  });

  it('also come from trees that are outside the picture themselves', () => {
    visit('garden', 385, 0);
    const picture = new Set(world.scene.getActiveMeshes().data.slice(0, world.scene.getActiveMeshes().length));
    const { direction } = world.scene.getLightByName('sun') as DirectionalLight;
    // Where the light that passes the tree meets the ground behind it.
    const shadowInPicture = casting.filter((mesh) => {
      if (picture.has(mesh)) return false;
      for (const corner of corners(mesh)) {
        const ground = corner.add(direction.scale((groundY(corner.x) - corner.y) / direction.y));
        if (Frustum.IsPointInFrustum(ground, world.scene.frustumPlanes)) return true;
      }
      return false;
    });
    expect(shadowInPicture.map((mesh) => mesh.name)).toEqual(expect.arrayContaining(['c', 'c2']));
  });
});
