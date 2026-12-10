// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Game } from '../src/core/game';
import type { HairStyle } from '../src/core/look';
import { buy, newWardrobe } from '../src/core/shop';
import { girlLook, GirlView } from '../src/render/girlView';

let engine: NullEngine;
let scene: Scene;

beforeEach(() => {
  engine = new NullEngine();
  scene = new Scene(engine);
});

afterEach(() => {
  engine.dispose();
});

const hair: [HairStyle, meshName: string, count: number][] = [
  ['zoepfe', 'pigtail', 2],
  ['zopf', 'braid', 6],
  ['pippi', 'pippiBraid', 2],
  ['kurz', 'hairBack', 1],
  ['stoppel', 'hairBack', 1],
  ['lang', 'hairLong', 1],
  ['pferdeschwanz', 'ponytail', 1],
  ['dutt', 'bun', 1],
];

it.each(hair)('builds the selected %s hairstyle and disposes it on replacement', (hairStyle, meshName, count) => {
  const wardrobe = newWardrobe();
  wardrobe.look.hairStyle = hairStyle;
  const view = new GirlView(scene, girlLook(wardrobe), vi.fn());
  expect(view.root.getChildMeshes().filter((mesh) => mesh.name === meshName)).toHaveLength(count);
  view.dispose();
  expect(scene.getMeshByName(meshName)).toBeNull();
});

const hairAccessories = [
  ['reif-rot', 'hairband', 1],
  ['reif-blumen', 'flower', 7],
  ['bow-rosa', 'bowLoop', 2],
  ['clip-stern', 'hairClip', 1],
  ['clip-herz', 'hairClip', 1],
] as const;

it.each(hairAccessories)('renders the purchased %s accessory', (item, meshName, count) => {
  const wardrobe = newWardrobe();
  wardrobe.money = 10;
  expect(buy(wardrobe, item)).toBe('ok');
  const view = new GirlView(scene, girlLook(wardrobe), vi.fn());
  expect(view.root.getChildMeshes().filter((mesh) => mesh.name === meshName)).toHaveLength(count);
});

it.each([
  ['ear-perle', 'pearl'],
  ['ear-herz', 'earring'],
  ['ear-stern', 'earring'],
] as const)('renders a pair of purchased earrings for %s', (item, meshName) => {
  const wardrobe = newWardrobe();
  wardrobe.money = 10;
  expect(buy(wardrobe, item)).toBe('ok');
  const view = new GirlView(scene, girlLook(wardrobe), vi.fn());
  expect(view.root.getChildMeshes().filter((mesh) => mesh.name === meshName)).toHaveLength(2);
});

it('renders the chosen clothes, backpack, nails and face together', () => {
  const wardrobe = newWardrobe();
  wardrobe.money = 30;
  for (const id of ['pants-jeans', 'backpack', 'nails-gold']) expect(buy(wardrobe, id)).toBe('ok');
  Object.assign(wardrobe.look, { eyes: 'glitzer', mouth: 'katze', freckles: true });
  const view = new GirlView(scene, girlLook(wardrobe), vi.fn());
  const meshes = view.root.getChildMeshes();
  for (const [name, count] of Object.entries({ trousers: 1, strap: 2, nails: 2, freckle: 6, lash: 2, catMouth: 2 })) {
    expect(
      meshes.filter((mesh) => mesh.name === name),
      name,
    ).toHaveLength(count);
  }
  expect(scene.getMeshByName('skirt')).toBeNull();
});

it('moves the girl, raises the wand and changes posture when she carries a cat', () => {
  const game = new Game();
  game.wardrobe.look.eyes = 'froh';
  game.wardrobe.look.mouth = 'offen';
  const view = new GirlView(scene, girlLook(game.wardrobe), vi.fn());
  expect(scene.getMeshByName('mouthO')).not.toBeNull();
  expect(view.root.getChildMeshes().filter((mesh) => mesh.name === 'happyEye')).toHaveLength(2);

  const wand = scene.getMeshByName('wandStar')!;
  view.cast();
  view.update(game.girl, 0.1, false);
  expect(wand.scaling.x).toBeGreaterThan(0.5);

  Object.assign(game.girl, { x: 20, y: 5, z: 1, onGround: false, facing: -1 });
  view.update(game.girl, 0.5, true);
  expect(view.root.position.asArray()).toEqual([20, 5, 1]);
  const shoulder = scene.getTransformNodeByName('shoulder')!;
  expect(shoulder.rotation.z).toBeLessThan(-1);

  game.girl.carrying = game.cats[0].id;
  view.update(game.girl, 0.1, true);
  expect(shoulder.rotation.x).toBeCloseTo(-1.25);
  expect(shoulder.rotation.z).toBeCloseTo(-0.35);
});

it('turns the girl toward and away from the camera and tolerates a retired hair accessory', () => {
  const game = new Game();
  game.wardrobe.outfit.headband = 'retired-headband';
  const view = new GirlView(scene, girlLook(game.wardrobe), vi.fn());
  expect(scene.getMeshByName('headband')).toBeNull();
  const body = scene.getTransformNodeByName('girlBody')!;
  game.girl.vz = 1;
  view.update(game.girl, 0.1, false);
  expect(body.rotation.y).toBeCloseTo(-2.6);
  game.girl.vz = -1;
  view.update(game.girl, 0.1, false);
  expect(body.rotation.y).toBeCloseTo(-0.15);
});
