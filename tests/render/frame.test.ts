// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/**
 * What is drawn in one frame of the whole, real world. Leaving out what nobody can see keeps the game fast; these
 * tests compare the short lists with a plain check of everything, so nothing that can be seen is ever missing.
 */
import '../support/canvas';
import '../support/quiet';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { Frustum } from '@babylonjs/core/Maths/math.frustum';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Node } from '@babylonjs/core/node';
import { NullEngine, NullEngineOptions } from '@babylonjs/core/Engines/nullEngine';
import { Game } from '../../src/core/game';
import { bounds, groundY, type Place } from '../../src/core/world';
import { World } from '../../src/render/world';

const screen = new NullEngineOptions();
let engine: NullEngine;
let game: Game;
let world: World;
/** The meshes that went into the shadow map in the last frame. */
let casting: readonly AbstractMesh[] = [];

// The first test builds the world and the others go on in it, because each world needs about 100 MB. It is not built
// before all tests: that would be credited to none of them, and the mutation tests would then need every test for nearly
// every change in src/render.
let built = false;
beforeEach(() => {
  if (built) return;
  built = true;
  engine = new NullEngine(screen);
  game = new Game(7, 6);
  world = new World(engine, game);
  const map = shadows().getShadowMap()!;
  const choose = map.getCustomRenderList;
  map.getCustomRenderList = (...args) => (casting = [...(choose?.(...args) ?? casters())]);
});

afterEach(() => {
  world.camera.fov = 0.72;
  game.girl.backpack = [];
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

/** Puts the girl there, with some cats around her, and draws a frame in a window of that size. */
function visit(place: Place, x: number, y: number, [width, height] = [1280, 720]): void {
  Object.assign(screen, { renderWidth: width, renderHeight: height });
  Object.assign(game.girl, { place, x, y, z: 0, facing: 1 });
  game.cats.forEach((cat, i) => Object.assign(cat, { place, x: x - 6 + (i % 6) * 2.5, y, z: 1, mood: 'sit' }));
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
/** Every caster that is not hidden and has a corner inside the shadow map, by a plain look at all of them. */
function reachingTheMap(): AbstractMesh[] {
  const sun = shadows().getTransformMatrix();
  const p = new Vector3();
  return casters().filter((mesh) => {
    if (!mesh.isEnabled()) return false;
    for (const corner of corners(mesh)) {
      Vector3.TransformCoordinatesToRef(corner, sun, p);
      if (Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) <= 1) return true;
    }
    return false;
  });
}

const names = (meshes: Iterable<AbstractMesh>) => [...meshes].map((m) => `${m.name} ${m.uniqueId}`);

/** The meshes in the picture, as the scene chose them for the last frame. */
function active(): AbstractMesh[] {
  const { data, length } = world.scene.getActiveMeshes();
  return data.slice(0, length);
}

describe('the picture', () => {
  /**
   * Asks every mesh of the whole scene. Babylon draws a mesh when the ball around it touches the picture; the ball is
   * bigger than the mesh, so it can only be seen when the box around it does so too.
   */
  function expectNothingMissing(why = ''): void {
    const { meshes, frustumPlanes } = world.scene;
    const drawn = new Set(active());
    const touching = new Set(meshes.filter((m) => m.isEnabled() && m.isVisible && m.isInFrustum(frustumPlanes)));
    const seen = [...touching].filter((m) => m.getBoundingInfo().boundingBox.isInFrustum(frustumPlanes));
    expect(names(seen.filter((m) => !drawn.has(m))), why).toEqual([]);
    expect(names([...drawn].filter((m) => !touching.has(m))), why).toEqual([]);
    expect(seen.length).toBeGreaterThan(50);
  }
  /** The meshes the scene asks in a frame whether they are in the picture. */
  function candidates(): AbstractMesh[] {
    const { data, length } = world.scene.getActiveMeshCandidates();
    return data.slice(0, length);
  }

  const WINDOWS: readonly [width: number, height: number][] = [
    [1280, 720],
    [390, 844],
    [3440, 1440],
    [5120, 600],
    [300, 200],
  ];

  it.each(PLACES)('at %s has everything that can be seen, in every window', (_, place, x, y) => {
    for (const window of WINDOWS) {
      visit(place, x, y, window);
      expect(world.scene.getEngine().getAspectRatio(world.camera)).toBeCloseTo(window[0] / window[1]);
      expectNothingMissing(window.join(' x '));
    }
  });

  it.each([0.2, 0.72, 1.4])('has everything that can be seen, whether near or far (angle %d)', (angle) => {
    world.camera.fov = angle;
    for (const x of [22, 385, 515]) {
      visit('garden', x, 0);
      expectNothingMissing();
    }
  });

  it('keeps up when she flies along quickly', () => {
    visit('garden', 330, 6);
    for (let i = 0; i < 5; i++) {
      game.girl.x += 30;
      world.update(0.2, true);
      world.render();
      expectNothingMissing();
    }
  });

  it('is chosen from a short list, not from all plants of the world', () => {
    // Thousands of plants, and hundreds of other things.
    const plants = world.scene.meshes.filter((m) => m.isWorldMatrixFrozen).length;
    expect(plants).toBeGreaterThan(4000);
    for (const [name, place, x, y] of PLACES) {
      visit(place, x, y);
      const asked = candidates();
      expect(new Set(asked).size, name).toBe(asked.length);
      const askedPlants = asked.filter((m) => m.isWorldMatrixFrozen).length;
      expect(asked.length - askedPlants, name).toBe(world.scene.meshes.length - plants);
      if (place === 'garden') expect(askedPlants, name).toBeLessThan(plants / 3);
      else expect(askedPlants, name).toBe(0);
    }
  });

  it('keeps only things still that never move, exactly where they were put', () => {
    const still = world.scene.meshes.filter((m) => m.isWorldMatrixFrozen);
    expect([...new Set(still.map((m) => m.name))].sort()).toEqual(['b', 'berry', 'bushPuff', 'c', 'c2', 'coconut', 'f', 'frond', 'palmRing', 't']);
    const moved = still.filter((plant) => {
      const before = plant.getWorldMatrix().clone();
      plant.unfreezeWorldMatrix();
      const after = plant.getWorldMatrix();
      plant.freezeWorldMatrix();
      return !after.equalsWithEpsilon(before, 1e-6);
    });
    expect(names(moved)).toEqual([]);
  });

  it('leaves out a plant that is hidden or taken away', () => {
    visit('garden', 240, 0);
    const [hidden, gone, ...others] = active().filter((m) => m.name === 'f');
    expect(others.length).toBeGreaterThan(20);
    hidden.setEnabled(false);
    gone.dispose();
    world.render();
    expect(names(active().filter((m) => m.name === 'f'))).toEqual(names(others));
    expect(candidates().includes(gone)).toBe(false);
    hidden.setEnabled(true);
    world.render();
    expect(active().includes(hidden)).toBe(true);
  });
});

describe('many cats', () => {
  /** Everything that costs memory or time, also what the shadow map keeps. */
  const counts = () => {
    const { meshes, transformNodes, materials, geometries } = world.scene;
    return [meshes, transformNodes, materials, geometries, casters()].map((list) => list.length);
  };
  /** Draw calls for the picture: all copies of one shape are drawn at once. */
  const draws = () => new Set(active().map((m) => (m.isAnInstance ? (m as InstancedMesh).sourceMesh : m))).size;

  it('of the same colour cost no more shapes and draw calls than one, and leave nothing behind', () => {
    const own = [...game.cats];
    for (const cat of own) cat.coat = 'grau';
    world.syncCats();
    visit('garden', 385, 0);
    const [before, drawsBefore] = [counts(), draws()];
    for (let i = 0; i < 10; i++) game.cats.push({ ...own[0], id: 900 + i, size: 0.7 + i * 0.05 });
    world.syncCats();
    visit('garden', 385, 0);
    const [, , materials, geometries, casting] = counts();
    expect([materials, geometries, casting]).toEqual([before[2], before[3], before[4] + 20]);
    expect(active().filter((m) => m.name === 'catSkull')).toHaveLength(16);
    expect(draws()).toBe(drawsBefore);
    game.cats.splice(own.length);
    world.syncCats();
    expect(counts()).toEqual(before);
  });

  it('may change their colours again and again without leaving anything behind', () => {
    const paint = (coats: string[]) => {
      game.cats.forEach((cat, i) => (cat.coat = coats[i % coats.length]));
      world.syncCats();
      world.render();
      return counts();
    };
    const before = paint(['grau', 'lila', 'dreifarbig']);
    paint(['orange', 'grau']);
    paint(['dreifarbig']);
    expect(paint(['grau', 'lila', 'dreifarbig'])).toEqual(before);
  });

  it('are seen and have a shadow in the backpack and in her arms too', () => {
    visit('garden', 240, 0);
    const [a, b, c, d] = game.cats;
    for (const cat of [a, b, c]) cat.mood = 'backpack';
    d.mood = 'carried';
    game.girl.backpack = [a.id, b.id, c.id];
    for (const cat of [a, b, c, d]) Object.assign(cat, { x: 240, y: 0, z: 0 });
    world.update(0.1, false);
    world.render();
    for (const meshes of [active(), casting]) expect(meshes.filter((m) => m.name === 'catSkull')).toHaveLength(game.cats.length);
  });
});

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

  it('come from decorations in the very frame in which these are put up', () => {
    visit('house', 2045, 0);
    const hidden = casters().filter((mesh) => !mesh.isEnabled());
    expect(names(hidden.filter((mesh) => casting.includes(mesh)))).toEqual([]);
    for (const mesh of hidden) for (let node: Node | null = mesh; node; node = node.parent) node.setEnabled(true);
    world.render();
    const near = new Set(reachingTheMap());
    expect(hidden.filter((mesh) => near.has(mesh)).length).toBeGreaterThan(10);
    expectShortList();
    for (const mesh of hidden) mesh.setEnabled(false);
  });

  it('also come from trees that are outside the picture themselves', () => {
    visit('garden', 385, 0);
    const picture = new Set(active());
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
