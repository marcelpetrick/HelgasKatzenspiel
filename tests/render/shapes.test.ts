// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Scene } from '@babylonjs/core/scene';
import { Canvas, short } from '../support/canvas';
import { newScene, painting, palette } from '../support/stage';

type Shapes = typeof import('../../src/render/shapes');

let scene: Scene;
let shapes: Shapes;

beforeEach(async () => {
  // The signs remember each other, so every test starts with a fresh copy.
  vi.resetModules();
  shapes = await import('../../src/render/shapes');
  scene = newScene();
});

afterEach(() => {
  Reflect.deleteProperty(document, 'fonts');
});

const rounded = (points: [number, number][]) => points.map((p) => p.map(short));

describe('flat shapes', () => {
  it('draws a heart: a dent at the top, two bows and a tip', () => {
    expect(rounded(shapes.heartOutline(8))).toEqual([
      [0, 0.235],
      [0.166, 0.43],
      [0.471, 0.206],
      [0.166, -0.194],
      [0, -0.412],
      [-0.166, -0.194],
      [-0.471, 0.206],
      [-0.166, 0.43],
    ]);
    expect(shapes.heartOutline()).toHaveLength(48);
  });

  it('draws a star with five tips, the first one at the top', () => {
    expect(rounded(shapes.starOutline())).toEqual([
      [0, 0.5],
      [-0.129, 0.178],
      [-0.476, 0.155],
      [-0.209, -0.068],
      [-0.294, -0.405],
      [0, -0.22],
      [0.294, -0.405],
      [0.209, -0.068],
      [0.476, 0.155],
      [0.129, 0.178],
    ]);
  });

  it('fills an outline with triangles around its middle', () => {
    const fan = shapes.fanMesh(scene, 'square', [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ]);
    expect(fan.name).toBe('square');
    expect([...fan.getVerticesData('position')!]).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0, -1, 0, 0, 0, -1, 0]);
    expect([...fan.getIndices()!]).toEqual([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1]);
    expect([...fan.getVerticesData('normal')!].slice(0, 3).map(short)).toEqual([0, 0, -1]);
  });
});

describe('colours', () => {
  it('mixes soft and glowing ones', () => {
    shapes.material(scene, 'soft', '#ff8040');
    shapes.material(scene, 'shiny', '#ff8040', 0.8, 0.5);
    shapes.glowMaterial(scene, 'bright', '#ff8040');
    expect(palette(scene)).toEqual([
      'soft: #ff8040, glow #0f0804, shine #333333 32',
      'shiny: #ff8040, glow #804020, shine #cccccc 32',
      'bright: #ffffff, glow #ff8040, shine #ffffff 64, both sides, unlit',
    ]);
  });
});

describe('signs', () => {
  it('are painted with big letters, smaller ones for a long text', () => {
    shapes.signMaterial(scene, 'short', 'Hallo', '#112233', '#ffeedd');
    shapes.signMaterial(scene, 'long', 'Ein ziemlich langer Text', '#112233', '#ffeedd', 2);
    shapes.signMaterial(scene, 'empty', '', '#112233', '#ffeedd', 1);
    expect(painting(scene, 'shortMat')).toEqual([
      'fillStyle = #ffeedd',
      'fillRect(0, 0, 1024, 256)',
      'fillStyle = #112233',
      'font = bold 130px Fredoka, "Nunito", sans-serif',
      'textAlign = center',
      'textBaseline = middle',
      'fillText(Hallo, 512, 136)',
    ]);
    const font = (name: string) => painting(scene, name).find((line) => line.startsWith('font'));
    expect(font('longMat')).toMatch(/^font = bold 34\.13\d+px /);
    expect(font('emptyMat')).toMatch(/^font = bold 130px /);
    expect(palette(scene)[0]).toBe('shortMat: #ffffff, glow #737373, shine #000000 64, texture short 1024x256');
  });

  it('are all painted again once the round letters have been loaded', async () => {
    const load = vi.fn(() => Promise.resolve([]));
    Object.assign(document, { fonts: { load } });
    shapes.signMaterial(scene, 'first', 'eins', '#112233', '#ffeedd');
    shapes.signMaterial(scene, 'second', 'zwei', '#112233', '#ffeedd');
    expect(load.mock.calls).toEqual([['bold 130px Fredoka']]);
    expect(painting(scene, 'firstMat')).toHaveLength(7);
    await Promise.resolve();
    for (const name of ['firstMat', 'secondMat']) expect(painting(scene, name).slice(7)).toEqual(painting(scene, name).slice(0, 7));
  });

  it('also work without a page around them', () => {
    vi.stubGlobal('document', undefined);
    vi.stubGlobal('OffscreenCanvas', Canvas);
    shapes.signMaterial(scene, 'sign', 'Hallo', '#112233', '#ffeedd');
    vi.unstubAllGlobals();
    expect(painting(scene, 'signMat').at(-1)).toBe('fillText(Hallo, 512, 136)');
  });
});
