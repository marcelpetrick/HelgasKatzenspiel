// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { GlowLayer } from '@babylonjs/core/Layers/glowLayer';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Game } from '../src/core/game';
import { BUILDINGS, type Building } from '../src/core/world';
import { CatView } from '../src/render/catView';
import { Effects } from '../src/render/effects';
import { buildLandscape } from '../src/render/landscape';
import { buildSchool } from '../src/render/schoolBuilding';
import { buildShop } from '../src/render/shopBuilding';

let engine: NullEngine;
let scene: Scene;

beforeEach(() => {
  engine = new NullEngine();
  scene = new Scene(engine);
});

afterEach(() => {
  vi.restoreAllMocks();
  engine.dispose();
});

it('faces left in the player’s arms and lowers the cat’s head when it eats', () => {
  const cat = new Game().cats[0];
  const view = new CatView(scene, cat, vi.fn());
  cat.mood = 'carried';
  view.update(cat, 1, -1);
  expect(view.root.rotation.y).toBeCloseTo(Math.PI - 0.9);
  cat.mood = 'eat';
  view.update(cat, 0.2, 1);
  const head = scene.getTransformNodeByName('catHead')!;
  expect(head.rotation.z).toBeLessThan(-0.6);
  vi.spyOn(Math, 'sin').mockReturnValueOnce(1);
  cat.mood = 'squabble';
  view.update(cat, 0.2, 1);
  expect(head.rotation.z).toBe(0);
  expect(scene.getTransformNodeByName('catBody')!.position.y).toBeCloseTo(0.2);
});

it('uses the visible base food and fish meshes if Babylon cannot merge their parts', () => {
  vi.spyOn(Mesh, 'MergeMeshes').mockReturnValueOnce(null).mockReturnValueOnce(null);
  const glow = new GlowLayer('testGlow', scene);
  const effects = new Effects(scene, glow);
  effects.feed(1, 0, 0, false);
  effects.feed(2, 0, 0, true);
  expect(scene.getMeshByName('dish')?.isVisible).toBe(false);
  expect(scene.getMeshByName('fishBody')?.isVisible).toBe(false);
  const bowls = scene.meshes.filter((mesh) => mesh.name === 'bowl');
  expect(bowls).toHaveLength(2);
  expect(bowls.map((mesh) => mesh.rotation.z)).toEqual([0, 0.2]);
  effects.collectCoin(100);
  expect(scene.meshes.some((mesh) => mesh.name === 'p')).toBe(false);
});

it('recycles a cloud as it drifts beyond the visible landscape', () => {
  const tick = buildLandscape(scene, vi.fn());
  const cloud = scene.getTransformNodeByName('cloud')!;
  cloud.position.x = 720;
  tick(1);
  expect(cloud.position.x).toBe(-120);
  tick(1);
  expect(cloud.position.x).toBeCloseTo(-119.4);
});

it('still creates an instanced blossom when the renderer cannot merge its pieces', () => {
  const merge = vi.spyOn(Mesh, 'MergeMeshes').mockReturnValueOnce(null);
  buildLandscape(scene, vi.fn());
  expect(merge).toHaveBeenCalled();
  expect(scene.getMeshByName('stem')?.isVisible).toBe(false);
  expect(scene.getMeshByName('b')).not.toBeNull();
});

it('reports missing building data without building a misplaced scene', () => {
  const buildings = BUILDINGS as Building[];
  const previous = buildings.splice(0, buildings.length);
  try {
    expect(() => buildSchool(scene, vi.fn())).toThrow('no school in the world layout');
    expect(() => buildShop(scene, vi.fn())).toThrow('no shop in the world layout');
    expect(scene.transformNodes).toHaveLength(0);
  } finally {
    buildings.push(...previous);
  }
});
