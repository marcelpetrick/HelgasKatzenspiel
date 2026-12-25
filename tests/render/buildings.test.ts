// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/** Every part of the houses in the garden, by its place, size and colour, as the player sees them. */
import { expect, it } from 'vitest';
import { look, newScene, painting, palette, Shadows } from '../support/stage';
import { buildHouse } from '../../src/render/house';
import { buildSchool } from '../../src/render/schoolBuilding';
import { buildShop } from '../../src/render/shopBuilding';

it('builds the pink house with its heart window, door, flower boxes and chimney', () => {
  const scene = newScene();
  const shadows = new Shadows();
  expect(look([buildHouse(scene, shadows.add)], shadows)).toMatchSnapshot();
  expect(palette(scene)).toMatchSnapshot();
});

it('builds the cat shop with a striped awning, a sign and goods in the window', () => {
  const scene = newScene();
  const shadows = new Shadows();
  expect(look([buildShop(scene, shadows.add)], shadows)).toMatchSnapshot();
  expect(palette(scene)).toMatchSnapshot();
  expect(painting(scene, 'shopSignMat')).toContain('fillText(🐱 Katzenladen, 512, 136)');
});

it('builds the school with its bell tower, clock and a sum on the board', () => {
  const scene = newScene();
  const shadows = new Shadows();
  expect(look([buildSchool(scene, shadows.add)], shadows)).toMatchSnapshot();
  expect(palette(scene)).toMatchSnapshot();
  expect(painting(scene, 'schoolSignMat')).toContain('fillText(✏️ Schule, 512, 136)');
  expect(painting(scene, 'chalkTextMat')).toEqual([
    'fillStyle = #2f5d3a',
    'fillRect(0, 0, 427, 256)',
    'fillStyle = #ffffff',
    'font = bold 75.91111111111111px Fredoka, "Nunito", sans-serif',
    'textAlign = center',
    'textBaseline = middle',
    'fillText(2 + 3 = 5, 213.5, 136)',
  ]);
});
