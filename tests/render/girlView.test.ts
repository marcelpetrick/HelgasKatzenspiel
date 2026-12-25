// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Scene } from '@babylonjs/core/scene';
import { short } from '../support/canvas';
import { all, look, newScene, only, palette, Shadows, xyz } from '../support/stage';
import type { Girl } from '../../src/core/game';
import type { Look } from '../../src/core/look';
import { newWardrobe } from '../../src/core/shop';
import { type GirlLook, girlLook, GirlView } from '../../src/render/girlView';

let scene: Scene;

beforeEach(() => {
  scene = newScene();
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
});

afterEach(() => {
  vi.restoreAllMocks();
});

const plain: GirlLook = {
  ...({ skin: '#ffd2b5', hair: '#8a4b2a', hairStyle: 'stoppel', eyes: 'froh', mouth: 'laecheln', freckles: false } as const),
  ...{ top: '#111111', skirt: '#222222', pants: false, shoes: '#333333', nails: null, backpack: false },
  hairAcc: { style: 'none', color: '' },
  earrings: { style: 'none', color: '' },
};

function dress(more: Partial<GirlLook> = {}) {
  const shadows = new Shadows();
  const view = new GirlView(scene, { ...plain, ...more }, shadows.add);
  return { view, shadows };
}

/** All parts that are not on the plainest girl, with their colours; those are the ones a choice adds or changes. */
function changes(more: Partial<GirlLook>): string[] {
  const seen = (view: GirlView, shadows: Shadows) => [...look([view.root], shadows), ...palette(scene)];
  const first = dress();
  const usual = new Set(seen(first.view, first.shadows));
  first.view.dispose();
  const { view, shadows } = dress(more);
  const different = seen(view, shadows).filter((line) => !usual.has(line));
  view.dispose();
  return different.map((line) => line.trim());
}

describe('the look of the girl', () => {
  it('takes colours and shapes from what she wears', () => {
    const wardrobe = newWardrobe();
    expect(girlLook(wardrobe)).toMatchInlineSnapshot(`
      {
        "backpack": false,
        "earrings": {
          "color": "#ffffff",
          "style": "none",
        },
        "eyes": "rund",
        "freckles": false,
        "hair": "#8a4b2a",
        "hairAcc": {
          "color": "#ff9fc6",
          "style": "ears",
        },
        "hairStyle": "zoepfe",
        "mouth": "laecheln",
        "nails": null,
        "pants": false,
        "shoes": "#e0567a",
        "skin": "#ffd2b5",
        "skirt": "#b388ff",
        "top": "#ff7eb6",
      }
    `);
    Object.assign(wardrobe, { wearBackpack: true });
    Object.assign(wardrobe.outfit, { skirt: 'pants-jeans', headband: 'clip-stern', earrings: 'ear-herz', nails: 'nails-gold' });
    wardrobe.look.freckles = true;
    expect(girlLook(wardrobe)).toMatchInlineSnapshot(`
      {
        "backpack": true,
        "earrings": {
          "color": "#ff5c8a",
          "style": "heart",
        },
        "eyes": "rund",
        "freckles": true,
        "hair": "#8a4b2a",
        "hairAcc": {
          "color": "#ffd23f",
          "style": "clip-star",
        },
        "hairStyle": "zoepfe",
        "mouth": "laecheln",
        "nails": "#ffc83d",
        "pants": true,
        "shoes": "#e0567a",
        "skin": "#ffd2b5",
        "skirt": "#3f6fb8",
        "top": "#ff7eb6",
      }
    `);
  });

  it('is a round-headed girl with a skirt and a magic wand', () => {
    const { view, shadows } = dress();
    expect(look([view.root], shadows)).toMatchSnapshot();
    expect(palette(scene)).toMatchSnapshot();
  });

  it.each<Partial<GirlLook>>([
    ...(['froh', 'rund', 'glitzer'] as const).map((eyes) => ({ eyes })),
    ...(['zoepfe', 'zopf', 'pippi', 'kurz', 'lang', 'pferdeschwanz', 'dutt'] as const).map((hairStyle) => ({ hairStyle })),
    ...(['laecheln', 'offen', 'katze'] as const).map((mouth) => ({ mouth })),
    ...(['ears', 'band', 'flowers', 'bow', 'clip-star', 'clip-heart'] as const).map((style) => ({ hairAcc: { style, color: '#abcdef' } })),
    ...(['pearl', 'heart', 'star'] as const).map((style) => ({ earrings: { style, color: '#abcdef' } })),
    { freckles: true, nails: '#abcdef', pants: true, backpack: true },
  ])('leaves nothing behind when she changes her clothes from %j', (choice) => {
    dress(choice).view.dispose();
    expect([scene.meshes.length, scene.transformNodes.length, scene.materials.map((m) => m.name)]).toEqual([0, 0, []]);
  });

  it.each<Look['hairStyle']>(['zoepfe', 'zopf', 'pippi', 'kurz', 'lang', 'pferdeschwanz', 'dutt'])('can have the hairstyle "%s"', (hairStyle) => {
    expect(changes({ hairStyle })).toMatchSnapshot();
  });

  it.each(['ears', 'band', 'flowers', 'bow', 'clip-star', 'clip-heart'] as const)('can wear "%s" in her hair', (style) => {
    expect(changes({ hairAcc: { style, color: '#abcdef' } })).toMatchSnapshot();
  });

  it.each(['pearl', 'heart', 'star'] as const)('can wear earrings with a %s', (style) => {
    expect(changes({ earrings: { style, color: '#abcdef' } })).toMatchSnapshot();
  });

  it.each<Partial<GirlLook>>([
    { eyes: 'rund' },
    { eyes: 'glitzer' },
    { mouth: 'offen' },
    { mouth: 'katze' },
    { freckles: true },
    { nails: '#abcdef' },
    { pants: true },
    { backpack: true },
  ])('can have %o', (choice) => {
    expect(changes(choice)).toMatchSnapshot();
  });
});

describe('how the girl moves', () => {
  let view: GirlView;

  beforeEach(() => {
    ({ view } = dress({ eyes: 'rund' }));
  });

  function girl(more: Partial<Girl> = {}): Girl {
    return { ...{ x: 10, y: 2, z: 1, vx: 0, vy: 0, vz: 0, onGround: true, facing: 1, carrying: null, backpack: [], place: 'garden' }, ...more } as Girl;
  }

  function pose() {
    const turns = (name: string) => all(scene, name).map((n) => xyz(n.rotation));
    const body = only(scene, 'girlBody');
    return { at: xyz(view.root.position), up: short(body.position.y), bend: short(body.rotation.x), legs: turns('hip'), arms: turns('shoulder') };
  }

  it.each<[string, Partial<Girl>, boolean?]>([
    ['stands', {}],
    ['walks to the right', { vx: 3 }],
    ['walks to the back', { vz: 2 }],
    ['jumps', { onGround: false, vx: 3 }],
    ['flies', { onGround: false }, true],
    ['carries a cat', { carrying: 7 }],
    ['carries a cat through the air', { carrying: 7, onGround: false }, true],
  ])('%s', (_, state, flying = false) => {
    view.update(girl(state), 0.1, flying);
    expect(pose()).toMatchSnapshot();
  });

  it('comes to rest gently after walking', () => {
    view.update(girl({ vx: 3 }), 0.1, false);
    view.update(girl(), 0.05, false);
    // Half of the walk is still to be seen after half of the time, but the legs are together.
    expect(pose().legs).toEqual(['0 0 0', '0 0 0']);
    expect(pose().up).toBe(short(Math.sin(0.3) * 0.012));
    view.update(girl({ vx: 3 }), 0, false);
    expect(pose().legs[0]).toBe(`${short(Math.sin(0.55) * 0.7)} 0 0`);
    view.update(girl(), 1, false);
    view.update(girl({ vx: 3 }), 0, false);
    expect(pose().legs).toEqual(['0 0 0', '0 0 0']);
  });

  it('turns so that her face stays visible', () => {
    const yaw = (state: Partial<Girl>, dt = 1) => {
      view.update(girl(state), dt, false);
      return short(only(scene, 'girlBody').rotation.y);
    };
    expect(yaw({ facing: 1 })).toBe(-0.6);
    expect(yaw({ facing: -1 }, 0.05)).toBe(0);
    expect(yaw({ facing: -1 })).toBe(0.6);
    // Away from the camera she shows her back, towards it her face; sideways wins.
    expect(yaw({ facing: 1, vz: 2 })).toBe(-2.6);
    expect(yaw({ facing: -1, vz: 2 })).toBe(2.6);
    expect(yaw({ facing: 1, vz: -2 })).toBe(-0.15);
    expect(yaw({ facing: -1, vz: -2 })).toBe(0.15);
    expect(yaw({ facing: 1, vz: 2, vx: 3 })).toBe(-0.6);
    expect(yaw({ facing: 1, vz: -2, vx: 3 })).toBe(-0.6);
  });

  it('raises the wand for half a second when she does magic', () => {
    const star = only(scene, 'wandStar');
    const cast = () => [all(scene, 'shoulder')[1].rotation.z, star.scaling.x, star.rotation.z].map(short);
    view.update(girl(), 0, false);
    expect(cast()).toEqual([0.25, 0.32, 0]);
    view.cast();
    view.update(girl(), 0.1, false);
    expect(cast()).toEqual([2.4, short(0.32 * (1 + 0.4 * 2.5 + Math.sin(0.5) * 0.08)), 0.2]);
    view.update(girl(), 0.35, false);
    expect(cast()[0]).toBe(2.4);
    view.update(girl(), 0.1, false);
    expect(cast()[0]).toBe(2.4);
    view.update(girl(), 0.1, false);
    expect(cast()).toEqual([0.25, short(0.32 * (1 + Math.sin(3.25) * 0.08)), 1.3]);
  });

  it('knows where the star of the wand is', () => {
    view.update(girl(), 0.1, false);
    view.root.computeWorldMatrix(true);
    for (const n of view.root.getDescendants()) (n as typeof view.root).computeWorldMatrix(true);
    expect(xyz(view.wandTip())).toMatchInlineSnapshot(`"10.285 3.038 0.7"`);
  });

  it('bends down to pour, and stands up again', () => {
    view.pour();
    view.update(girl(), 0.35, false);
    expect(pose()).toMatchObject({ bend: 0.6, arms: ['-1.3 0 -0.2', '-1.3 0 0.2'] });
    view.update(girl(), 0.175, false);
    expect(pose().bend).toBe(short(Math.sin(Math.PI / 4) * 0.6));
    view.update(girl(), 0.2, false);
    view.update(girl(), 0.1, false);
    expect(pose()).toMatchObject({ bend: 0, arms: ['0 0 -0.25', '0 0 0.25'] });
  });

  it('blinks for a moment every few seconds, but not with happily closed eyes', () => {
    const eyes = (dt: number) => {
      view.update(girl(), dt, false);
      return all(scene, 'eye').map((e) => e.scaling.y);
    };
    expect(eyes(1.87)).toEqual([1, 1]);
    expect(eyes(0.02)).toEqual([0.15, 0.15]);
    expect(eyes(0.12)).toEqual([0.15, 0.15]);
    expect(eyes(3.37)).toEqual([1, 1]);
    expect(eyes(0.02)).toEqual([0.15, 0.15]);
    view.dispose();
    ({ view } = dress({ eyes: 'froh' }));
    expect(eyes(1.95)).toEqual([1, 1]);
  });
});
