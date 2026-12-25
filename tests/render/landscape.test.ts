// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/** The garden from the wood to the sea. It is always the same one, so it can be compared part by part. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { short } from '../support/canvas';
import { all, look, newScene, palette, Shadows, xyz } from '../support/stage';
import { buildLandscape } from '../../src/render/landscape';

afterEach(() => {
  vi.restoreAllMocks();
});

/** The points of a wide mesh at some places along it, with the colour of the ground there. */
function points(scene: Scene, name: string, places: readonly number[]): string[] {
  const mesh = scene.getMeshByName(name)!;
  const at = mesh.getVerticesData('position')!;
  const colors = mesh.getVerticesData('color');
  const count = at.length / 3;
  return places.map((part) => {
    const i = Math.floor((count - 1) * part);
    const color = colors ? ` coloured ${[0, 1, 2].map((c) => short(colors[i * 4 + c])).join(' ')}` : '';
    return `${[0, 1, 2].map((axis) => short(at[i * 3 + axis])).join(' ')}${color}`;
  });
}

describe('the landscape', () => {
  it('has a sky, hills, water, trees, bushes, flowers, clouds and a beach', () => {
    const scene = newScene();
    const shadows = new Shadows();
    buildLandscape(scene, shadows.add);
    // There are many trees, palms, clouds, bushes and big flowers: two of each show how they are built.
    const groups = ['tree', 'palm', 'cloud', 'bush', 'b'];
    const single = scene.rootNodes.filter((n) => !groups.includes(n.name));
    expect(look(single, shadows)).toMatchSnapshot();
    for (const name of groups) {
      const members = all(scene, name);
      expect(look([members[0], members[members.length - 1]], shadows), name).toMatchSnapshot();
      const row = (of: (n: number[]) => number) => (['x', 'y', 'z'] as const).map((axis) => short(of(members.map((m) => m.position[axis])))).join(' ');
      const summary = {
        count: members.length,
        parts: members.reduce((sum, m) => sum + m.getChildren().length, 0),
        least: row((v) => Math.min(...v)),
        most: row((v) => Math.max(...v)),
        middle: row((v) => v.reduce((a, b) => a + b, 0) / v.length),
        size: short(members.reduce((sum, m) => sum + m.scaling.x, 0) / members.length),
        turn: short(members.reduce((sum, m) => sum + m.rotation.y, 0) / members.length),
        casting: members.flatMap((m) => m.getChildMeshes()).filter((part) => shadows.casters.has(part)).length,
      };
      expect(summary, name).toMatchSnapshot();
    }
    expect(palette(scene)).toMatchSnapshot();
    const clear = scene.clearColor;
    expect([clear.r, clear.g, clear.b, clear.a].map(short)).toEqual([0.812, 0.902, 0.969, 1]);

    const places = [0, 0.03, 0.11, 0.2, 0.33, 0.45, 0.55, 0.62, 0.78, 0.86, 0.95, 1];
    for (const name of ['sky', 'grass', 'soil', 'hillNear', 'hillFar', 'mountains']) expect(points(scene, name, places), name).toMatchSnapshot();
    const sky = scene.getMeshByName('sky')!;
    expect([sky.infiniteDistance, sky.isPickable]).toEqual([true, false]);
  });

  it('keeps its flowers off the path and its trees away from the doors', () => {
    const scene = newScene();
    buildLandscape(scene, vi.fn());
    const flowers = [...all(scene, 'f'), ...all(scene, 'b')];
    expect(flowers.length).toBeGreaterThan(2500);
    expect(flowers.filter((f) => Math.abs(f.position.z) < 1)).toEqual([]);
    const front = (x: number, half: number) => all(scene, 'tree').filter((t) => t.position.z < 13 && Math.abs(t.position.x - x) < half);
    expect([front(22, 11), front(60, 11), front(96, 10)]).toEqual([[], [], []]);
  });

  it('lets the clouds drift slowly and start again on the left', () => {
    const scene = newScene();
    const tick = buildLandscape(scene, vi.fn());
    const [cloud, other] = all(scene, 'cloud');
    const [x, y] = [cloud.position.x, other.position.x];
    tick(2);
    expect(cloud.position.x).toBeCloseTo(x + 1.2);
    expect(other.position.x).toBeCloseTo(y + 1.2);
    cloud.position.x = 719.5;
    tick(0.5);
    expect(cloud.position.x).toBeCloseTo(719.8);
    tick(0.5);
    expect(cloud.position.x).toBe(-120);
  });

  it('still has big flowers when Babylon cannot join their parts', () => {
    vi.spyOn(Mesh, 'MergeMeshes').mockReturnValue(null);
    const scene = newScene();
    buildLandscape(scene, vi.fn());
    expect(all(scene, 'stem').map((m) => (m as Mesh).isVisible)).toEqual(Array(6).fill(false));
    expect(xyz(all(scene, 'b')[0].rotation)).not.toBe('0 0 0');
  });
});
