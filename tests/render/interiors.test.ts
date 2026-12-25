// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/** The rooms inside the house and the shop: all furniture, and what appears when something changes. */
import { describe, expect, it, vi } from 'vitest';
import { all, look, newScene, only, painting, palette, Shadows, xyz } from '../support/stage';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { buildInterior } from '../../src/render/interior';
import { buildShopInterior } from '../../src/render/shopInterior';

describe('the rooms of the house', () => {
  function house() {
    const scene = newScene();
    const shadows = new Shadows();
    return { scene, shadows, interior: buildInterior(scene, shadows.add) };
  }

  it('have their walls, furniture and things to buy', () => {
    const { scene, shadows, interior } = house();
    expect(look([interior.root], shadows)).toMatchSnapshot();
    expect(palette(scene)).toMatchSnapshot();
    expect(painting(scene, 'catPictureMat')).toContain('fillText(🐱, 164.5, 136)');
  });

  it('show milk and food in the bowls only while there is some', () => {
    const { scene, interior } = house();
    const [milk, food] = all(scene, 'fill');
    const full = () => [milk.isEnabled(), food.isEnabled()];
    expect(full()).toEqual([false, false]);
    interior.setBowls(true, false);
    expect(full()).toEqual([true, false]);
    interior.setBowls(false, true);
    expect(full()).toEqual([false, true]);
  });

  it('show exactly the decorations that were bought', () => {
    const { scene, interior } = house();
    const ids = ['deco-kratzbaum', 'deco-kissen', 'deco-blumen', 'deco-bild', 'deco-teppich', 'deco-lichter'];
    const shown = () => ids.filter((id) => only(scene, id).isEnabled());
    expect(shown()).toEqual([]);
    interior.setDeco(['deco-bild', 'deco-lichter']);
    expect(shown()).toEqual(['deco-bild', 'deco-lichter']);
    interior.setDeco(['deco-kissen']);
    expect(shown()).toEqual(['deco-kissen']);
  });

  it('serve a meal on the plate, a drink in the cup, and nothing for an unknown recipe', () => {
    const { scene, interior } = house();
    const table = () => ['dinner', 'dinnerPlate', 'dinnerFood', 'dinnerCup'].filter((name) => only(scene, name).isEnabled());
    const colour = () => (scene.getMaterialByName('dinnerFoodMat') as StandardMaterial).diffuseColor.toHexString().toLowerCase();
    expect(table()).toEqual([]);
    interior.setMeal('lauchsuppe');
    expect(table()).toEqual(['dinner', 'dinnerPlate', 'dinnerFood']);
    expect(colour()).toBe('#9ccf5a');
    interior.setMeal('kakao');
    expect(table()).toEqual(['dinner', 'dinnerCup']);
    expect(colour()).toBe('#8b5a3c');
    interior.setMeal(null);
    expect(table()).toEqual([]);
    interior.setMeal('retired-recipe');
    expect(table()).toEqual([]);
  });
});

describe('the cat shop inside', () => {
  it('has four full shelves, a door, a till and its shopkeeper', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const scene = newScene();
    const shadows = new Shadows();
    const { root } = buildShopInterior(scene, shadows.add);
    expect(look([root], shadows)).toMatchSnapshot();
    expect(palette(scene)).toMatchSnapshot();
    expect(['clothes', 'cats', 'kitchen', 'deco'].map((id) => painting(scene, `shelfSign-${id}Mat`).at(-1))).toEqual([
      'fillText(👗 Kleidung, 512, 136)',
      'fillText(🐱 Für Katzen, 512, 136)',
      'fillText(🍅 Küche, 512, 136)',
      'fillText(🏠 Deko, 512, 136)',
    ]);
    vi.restoreAllMocks();
  });

  it('lets the shopkeeper breathe and look around on the till', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const scene = newScene();
    const shop = buildShopInterior(scene, vi.fn());
    shop.tick(0.1);
    expect(xyz(only(scene, 'cat').position)).toBe('3010 1.3 1.85');
    const tail = all(scene, 'tailSeg')[0].rotation.x;
    shop.tick(0.5);
    expect(all(scene, 'tailSeg')[0].rotation.x).not.toBeCloseTo(tail, 2);
    expect(only(scene, 'catBody').position.y).toBe(0);
    vi.restoreAllMocks();
  });
});
