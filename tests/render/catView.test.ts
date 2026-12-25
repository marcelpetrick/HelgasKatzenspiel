// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Scene } from '@babylonjs/core/scene';
import { short } from '../support/canvas';
import { all, look, newScene, only, palette, Shadows, xyz } from '../support/stage';
import type { Cat } from '../../src/core/game';
import { CatView } from '../../src/render/catView';

let scene: Scene;

beforeEach(() => {
  scene = newScene();
  // Every cat then starts at the same point of its walk (3) and its breathing (5), and blinks after 3 s.
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function newCat(more: Partial<Cat> = {}): Cat {
  return {
    ...{ id: 1, name: 'Mimi', coat: 'grau', size: 1, growth: 1, x: 10, y: 2, z: 1, place: 'garden', dir: 1, dz: 0, speed: 1 },
    ...{ mood: 'sit', timer: 5, cooldown: 0, love: 0, bowl: null, toy: null, hideAt: null, plump: 0 },
    ...more,
  };
}

/** The pose of the cat: how high the body bounces, how the head, the legs and the start of the tail turn, and its eyes. */
function pose() {
  const turn = (name: string) => all(scene, name).map((n) => short(n.rotation.z));
  const [iris] = all(scene, 'iris');
  const [pupil] = all(scene, 'pupil');
  return {
    bounce: short(only(scene, 'catBody').position.y),
    nod: short(only(scene, 'catHead').rotation.x),
    head: short(only(scene, 'catHead').rotation.z),
    legs: turn('catHip'),
    tail: turn('tailSeg').slice(0, 2),
    sway: all(scene, 'tailSeg').map((n) => short(n.rotation.x)),
    eyes: [short(iris.scaling.y), short(pupil.scaling.y)],
  };
}

describe('a cat', () => {
  it('is built from soft round parts in the colours of its coat', () => {
    const shadows = new Shadows();
    const view = new CatView(scene, newCat({ coat: 'dreifarbig', size: 1.2, growth: 0.5 }), shadows.add);
    expect(view.coat).toBe('dreifarbig');
    expect(look([view.root], shadows)).toMatchSnapshot();
    expect(palette(scene)).toMatchSnapshot();
  });

  it('has spots only when its coat has some, and leaves nothing behind when it goes', () => {
    const view = new CatView(scene, newCat(), vi.fn());
    expect(all(scene, 'spot')).toHaveLength(0);
    expect(all(scene, 'spot2')).toHaveLength(0);
    view.dispose();
    expect([scene.meshes.length, scene.transformNodes.length, scene.materials.length]).toEqual([0, 0, 0]);
  });

  it('gets rounder in the middle when it is well fed', () => {
    const view = new CatView(scene, newCat(), vi.fn());
    const middle = () => [xyz(view.root.scaling), xyz(only(scene, 'catTorso').scaling), xyz(only(scene, 'catBelly').scaling)];
    view.update(newCat({ size: 1.2, growth: 0.5 }), 0, 1);
    expect(middle()).toEqual(['0.63 0.63 0.63', '1.15 0.62 0.6', '1.1 0.5 0.62']);
    view.update(newCat({ plump: 1 }), 0, 1);
    expect(middle()).toEqual(['1.176 1.176 1.176', '1.45 0.8 1.05', '1.4 0.65 1.07']);
  });
});

describe('where a cat is', () => {
  /** Place, size and direction after so much time that it has finished turning. */
  function placed(cat: Cat, girlFacing: number, packSlot?: number): string {
    const view = new CatView(scene, cat, vi.fn());
    view.update(cat, 1, girlFacing, packSlot);
    const place = `${xyz(view.root.position)}, size ${short(view.root.scaling.x)}, turned ${short(view.root.rotation.y)}`;
    view.dispose();
    return place;
  }

  it('stands where the game says, looking to its side and a little to the camera', () => {
    expect(placed(newCat(), 1)).toBe('10 2 1, size 1.05, turned 0.55');
    expect(placed(newCat({ dir: -1 }), 1)).toBe('10 2 1, size 1.05, turned 2.592');
  });

  it('lies in the arms of the girl, a bit smaller, looking where she looks', () => {
    expect(placed(newCat({ mood: 'carried' }), 1)).toBe('10.15 3.05 0.55, size 0.893, turned 0.9');
    expect(placed(newCat({ mood: 'carried' }), -1)).toBe('9.85 3.05 0.55, size 0.893, turned 2.242');
  });

  it('peeks out of the backpack, three cats side by side', () => {
    const packed = newCat({ mood: 'backpack' });
    expect([0, 1, 2].map((slot) => placed(packed, 1, slot))).toEqual([
      '9.331 4.05 1.572, size 0.525, turned 0.9',
      '9.58 4.05 1.623, size 0.525, turned 0.9',
      '9.829 4.05 1.673, size 0.525, turned 0.9',
    ]);
    expect(placed(packed, -1, 0)).toBe('10.669 4.05 1.673, size 0.525, turned 2.242');
    // Not in there after all: it stands beside her.
    expect(placed(packed, 1)).toBe('10 2 1, size 1.05, turned 0.55');
    expect(placed(newCat(), 1, 0)).toBe('10 2 1, size 1.05, turned 0.55');
  });

  it('turns smoothly, and not further than it wants to', () => {
    const view = new CatView(scene, newCat(), vi.fn());
    const left = newCat({ dir: -1 });
    view.update(left, 0.05, 1);
    expect(view.root.rotation.y).toBeCloseTo(0.5 + 0.3 * (Math.PI - 0.55 - 0.5), 5);
    view.update(left, 10, 1);
    expect(view.root.rotation.y).toBeCloseTo(Math.PI - 0.55, 5);
  });

  it('has its name and its hearts one and a half cat heights above it', () => {
    const view = new CatView(scene, newCat({ size: 2 }), vi.fn());
    view.root.position.set(1, 2, 3);
    expect(xyz(view.top())).toBe('1 5.15 3');
  });
});

describe('what a cat does', () => {
  it.each(['sit', 'walk', 'play', 'toBowl', 'toHide', 'happy', 'eat', 'squabble', 'carried', 'hidden'] as const)(
    'shows that it is in the mood "%s"',
    (mood) => {
      const cat = newCat({ mood });
      const view = new CatView(scene, cat, vi.fn());
      view.update(cat, 0.1, 1);
      expect(pose()).toMatchSnapshot();
    },
  );

  it('walks with its own speed, and runs when it plays', () => {
    const cat = newCat({ mood: 'walk', speed: 2 });
    const view = new CatView(scene, cat, vi.fn());
    view.update(cat, 0.1, 1);
    const step = (phase: number) => [short(Math.sin(phase) * 0.5), short(-Math.sin(phase) * 0.5)];
    expect(pose().legs.slice(0, 2)).toEqual(step(3 + 1.4));
    cat.mood = 'play';
    view.update(cat, 0.1, 1);
    expect(pose().legs.slice(0, 2)).toEqual(step(3 + 1.4 + 2.8));
    // Standing still keeps the place in the walk.
    cat.mood = 'sit';
    view.update(cat, 0.1, 1);
    expect(pose().legs).toEqual([0, 0, 0, 0]);
    cat.mood = 'walk';
    view.update(cat, 0, 1);
    expect(pose().legs.slice(0, 2)).toEqual(step(3 + 1.4 + 2.8));
  });

  it('starts every happy bounce from the ground', () => {
    const cat = newCat({ mood: 'happy' });
    const view = new CatView(scene, cat, vi.fn());
    view.update(cat, 0.1, 1);
    view.update(cat, 0.1, 1);
    expect(pose().bounce).toBe(short(Math.sin(2.8) * 0.12));
    cat.mood = 'sit';
    view.update(cat, 0.1, 1);
    expect(pose().bounce).toBe(0);
    cat.mood = 'happy';
    view.update(cat, 0.1, 1);
    expect(pose().bounce).toBe(short(Math.sin(1.4) * 0.12));
  });

  it('blinks for a moment every few seconds', () => {
    const cat = newCat();
    const view = new CatView(scene, cat, vi.fn());
    const eyes = (dt: number) => {
      view.update(cat, dt, 1);
      return pose().eyes;
    };
    expect(eyes(2.87)).toEqual([1.1, 1.3]);
    expect(eyes(0.02)).toEqual([0.15, 0.15]);
    expect(eyes(0.12)).toEqual([0.15, 0.15]);
    // The next one comes 3.5 s later.
    expect(eyes(3.37)).toEqual([1.1, 1.3]);
    expect(eyes(0.02)).toEqual([0.15, 0.15]);
  });
});
