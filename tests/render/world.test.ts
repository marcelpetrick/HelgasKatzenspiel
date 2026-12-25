// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/** The whole scene: light, camera, and how it follows the game. Landscape and buildings have their own tests; here they are one box each. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Material } from '@babylonjs/core/Materials/material';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import type { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import type { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { short } from '../support/canvas';
import { all, only, xyz } from '../support/stage';
import { Game, type GameEvent } from '../../src/core/game';
import * as shop from '../../src/render/shopBuilding';
import { World } from '../../src/render/world';

/** What the game told the buildings: one line per call. */
const told = vi.hoisted(() => [] as string[]);
/** Stands for a building: one box that throws a shadow. */
const box = vi.hoisted(() => (name: string) => (scene: Scene, addCaster: (m: Mesh) => void) => {
  addCaster(new Mesh(name, scene));
  const tell =
    (what: string) =>
    (...args: unknown[]) => {
      told.push(`${name}.${what} ${JSON.stringify(args)}`);
    };
  return { setBowls: tell('setBowls'), setMeal: tell('setMeal'), setDeco: tell('setDeco'), tick: tell('tick') };
});
vi.mock('../../src/render/landscape', () => ({ buildLandscape: (...args: Parameters<ReturnType<typeof box>>) => box('landscape')(...args).tick }));
vi.mock('../../src/render/house', () => ({ buildHouse: box('house') }));
vi.mock('../../src/render/shopBuilding', () => ({ buildShop: box('shop') }));
vi.mock('../../src/render/schoolBuilding', () => ({ buildSchool: box('school') }));
vi.mock('../../src/render/interior', () => ({ buildInterior: box('interior') }));
vi.mock('../../src/render/shopInterior', () => ({ buildShopInterior: box('shopInterior') }));

let game: Game;
let world: World;

beforeEach(() => {
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  told.length = 0;
  game = new Game();
  world = new World(new NullEngine(), game);
});

afterEach(() => {
  world.scene.getEngine().dispose();
  vi.restoreAllMocks();
});

const cats = () => all(world.scene, 'cat');
const view = (id: number) => cats()[game.cats.findIndex((c) => c.id === id)];
/** The flying pieces, by what they are and where they start. */
const pieces = () => all(world.scene, 'p').map((p) => `${(p as InstancedMesh).sourceMesh.name} ${xyz(p.position)}`);
const count = (name: string) => all(world.scene, name).length;
const look = () => {
  world.camera.getViewMatrix(true);
  return `${xyz(world.camera.position)} to ${xyz(world.camera.getTarget())}`;
};
const light = () => {
  const sun = world.scene.getLightByName('sun') as DirectionalLight;
  const ambient = world.scene.getLightByName('ambient')!;
  const post = world.scene.postProcessRenderPipelineManager.supportedPipelines[0] as DefaultRenderingPipeline;
  return [sun.intensity, ambient.intensity, post.bloomWeight, world.scene.fogDensity];
};

describe('the scene', () => {
  it('has warm sunlight, soft shadows, haze and a bright picture', () => {
    const { scene, camera } = world;
    const sun = scene.getLightByName('sun') as DirectionalLight;
    const ambient = scene.getLightByName('ambient') as HemisphericLight;
    const shadows = sun.getShadowGenerator() as ShadowGenerator;
    const post = scene.postProcessRenderPipelineManager.supportedPipelines[0] as DefaultRenderingPipeline;
    const glow = scene.effectLayers[0];
    expect({
      haze: [scene.fogMode, scene.fogColor.toHexString(), scene.fogDensity],
      sky: scene.clearColor.asArray(),
      camera: [camera.fov, camera.minZ, camera.maxZ, Object.keys(camera.inputs.attached).length],
      sun: [xyz(sun.direction), sun.diffuse.toHexString(), sun.autoUpdateExtends, sun.shadowFrustumSize, sun.shadowMinZ, sun.shadowMaxZ],
      ambient: [xyz(ambient.direction), ambient.diffuse.toHexString(), ambient.groundColor.toHexString(), ambient.specular.toHexString()],
      shadows: [shadows.mapSize, shadows.usePercentageCloserFiltering, shadows.filteringQuality, shadows.darkness, shadows.normalBias],
      glow: [glow.name, (glow as unknown as { intensity: number }).intensity],
      post: [post.fxaaEnabled, post.bloomEnabled, post.bloomThreshold, post.bloomKernel, post.bloomScale, post.imageProcessingEnabled],
      picture: [
        ...[post.imageProcessing.toneMappingEnabled, post.imageProcessing.toneMappingType, post.imageProcessing.exposure, post.imageProcessing.contrast],
        ...[post.imageProcessing.vignetteEnabled, post.imageProcessing.vignetteWeight, ...post.imageProcessing.vignetteColor.asArray()],
      ],
    }).toMatchInlineSnapshot(`
      {
        "ambient": [
          "0.2 1 -0.4",
          "#FFF6EC",
          "#7D8FB0",
          "#000000",
        ],
        "camera": [
          0.72,
          0.3,
          2500,
          0,
        ],
        "glow": [
          "glow",
          0.7,
        ],
        "haze": [
          2,
          "#CFE6F7",
          0.006,
        ],
        "picture": [
          true,
          1,
          1,
          1.12,
          true,
          1.4,
          0,
          0,
          0,
          0,
        ],
        "post": [
          true,
          true,
          0.8,
          64,
          0.5,
          true,
        ],
        "shadows": [
          2048,
          false,
          1,
          0.35,
          0.02,
        ],
        "sky": [
          0.8,
          0.9,
          0.97,
          1,
        ],
        "sun": [
          "-0.421 -0.748 0.514",
          "#FFF1D6",
          false,
          60,
          1,
          160,
        ],
      }
    `);
  });

  it('shows the landscape, the houses, the rooms, the girl, all cats and the coins from the start', () => {
    const casting = (world.scene.getLightByName('sun') as DirectionalLight).getShadowGenerator()!.getShadowMap()!.renderList!;
    const named = (name: string) => casting.filter((m) => m.name === name).length;
    expect(['landscape', 'house', 'shop', 'school', 'interior', 'shopInterior'].map(named)).toEqual([1, 1, 1, 1, 1, 1]);
    expect(casting.some((m) => m.isDescendantOf(only(world.scene, 'girl')))).toBe(true);
    expect(named('catTorso')).toBe(game.cats.length);
    expect(cats()).toHaveLength(6);
    expect(count('coinNode')).toBe(6);
    // The start-up events have been used up, so nobody hears them.
    expect(game.drainEvents()).toEqual([]);
  });

  it('draws a frame', () => {
    const render = vi.spyOn(world.scene, 'render');
    world.render();
    expect(render).toHaveBeenCalledOnce();
  });
});

describe('building the scene', () => {
  /** Notes the number of every material that goes through all meshes to mark them as changed; that is what makes loading slow. */
  function walks(): number[] {
    const walked: number[] = [];
    const proto = Material.prototype as unknown as { _markAllSubMeshesAsDirty: (this: Material, mark: unknown) => void };
    const original = proto._markAllSubMeshesAsDirty;
    vi.spyOn(proto, '_markAllSubMeshesAsDirty').mockImplementation(function (this: Material, mark) {
      if (!this.getScene().blockMaterialDirtyMechanism) walked.push(this.uniqueId);
      original.call(this, mark);
    });
    return walked;
  }

  it('marks every material exactly once, at the end, and draws nothing before', () => {
    const walked = walks();
    const drawn = vi.spyOn(Scene.prototype, 'render');
    const { scene } = new World(new NullEngine(), new Game());
    expect(walked.length).toBeGreaterThan(50);
    expect(walked).toEqual(scene.materials.map((m) => m.uniqueId));
    expect(drawn).not.toHaveBeenCalled();
    // From then on a change is noticed again.
    walked.length = 0;
    scene.materials[3].markAsDirty(Material.MiscDirtyFlag);
    expect(walked).toEqual([scene.materials[3].uniqueId]);
    scene.getEngine().dispose();
  });

  it('lets materials change again even when a part of the world cannot be built', () => {
    vi.spyOn(shop, 'buildShop').mockImplementation(() => {
      throw new Error('no shop');
    });
    const engine = new NullEngine();
    expect(() => new World(engine, new Game())).toThrow('no shop');
    expect(engine.scenes).toHaveLength(1);
    expect(engine.scenes[0].blockMaterialDirtyMechanism).toBe(false);
    engine.dispose();
  });
});

describe('the camera', () => {
  it('looks at the girl, a little ahead of her', () => {
    Object.assign(game.girl, { x: 100, y: 1, facing: 1 });
    world.update(1, false);
    expect(look()).toBe('101.5 5.6 -20 to 101.5 3.4 0');
    game.girl.facing = -1;
    world.update(1, false);
    expect(look()).toBe('98.5 5.6 -20 to 98.5 3.4 0');
    const sun = world.scene.getLightByName('sun') as DirectionalLight;
    expect(xyz(sun.position)).toBe('127.938 55.734 -35.98');
  });

  it('follows her smoothly, but jumps along through a door', () => {
    Object.assign(game.girl, { x: 100, y: 1, facing: 1 });
    world.update(1, false);
    game.girl.x = 110;
    world.update(0.1, false);
    expect(look()).toBe('104.5 5.6 -20 to 104.5 3.4 0');
    game.girl.x = 200;
    world.handleEvents([{ type: 'place', place: 'garden' }]);
    expect(look()).toBe('201.5 5.6 -20 to 201.5 3.4 0');
  });

  it('does not look over the ends of the world, and comes closer indoors, where the light is softer', () => {
    const seen = (place: 'garden' | 'house' | 'shop', x: number) => {
      Object.assign(game.girl, { place, x, y: 0, facing: 1 });
      world.update(1, false);
      return [look(), ...light()];
    };
    expect(seen('garden', -1000)).toMatchInlineSnapshot(`
      [
        "5 4.6 -20 to 5 2.4 0",
        1.6,
        0.75,
        0.3,
        0.006,
      ]
    `);
    expect(seen('garden', 1000)).toMatchInlineSnapshot(`
      [
        "549 4.6 -20 to 549 2.4 0",
        1.6,
        0.75,
        0.3,
        0.006,
      ]
    `);
    expect(seen('house', 2000)).toEqual(['2009.8 3.8 -14 to 2009.8 2.6 0', 0.75, 0.5, 0.08, 0]);
    expect(seen('house', 2050)).toMatchInlineSnapshot(`
      [
        "2042.2 3.8 -14 to 2042.2 2.6 0",
        0.75,
        0.5,
        0.08,
        0,
      ]
    `);
    expect(seen('shop', 3012)).toEqual(['3013.5 3.8 -14 to 3013.5 2.6 0', 0.75, 0.5, 0.08, 0]);
  });

  it('tells where a place is on the screen, also on sharp displays', () => {
    Object.assign(game.girl, { x: 100, y: 1, facing: 1 });
    world.update(1, false);
    world.scene.updateTransformMatrix(true);
    const at = (x: number, y: number, z: number) => {
      const p = world.project(new Vector3(x, y, z));
      return [Math.round(p.x), Math.round(p.y), p.visible];
    };
    expect(at(101.5, 3.4, 0)).toEqual([256, 128, true]);
    expect(at(104.5, 5.4, 0)).toMatchInlineSnapshot(`
      [
        307,
        94,
        true,
      ]
    `);
    expect(at(101.5, 3.4, -40)[2]).toBe(false);
    expect(at(101.5, 3.4, 3000)[2]).toBe(false);
    vi.spyOn(world.scene.getEngine(), 'getHardwareScalingLevel').mockReturnValue(0.5);
    expect(at(101.5, 3.4, 0)).toEqual([128, 64, true]);
  });
});

describe('cats', () => {
  it('get a new view for a new coat, and lose it when they leave', () => {
    const [first, second] = cats();
    world.syncCats();
    expect(cats().slice(0, 2)).toEqual([first, second]);
    game.cats[0].coat = 'lila';
    world.syncCats();
    expect(first.isDisposed()).toBe(true);
    expect(second.isDisposed()).toBe(false);
    const all = cats().length;
    const gone = game.cats.pop()!;
    world.syncCats();
    expect(cats()).toHaveLength(all - 1);
    expect(world.catTop(gone.id)).toBeNull();
  });

  it('are shown where the game has them, also in the backpack', () => {
    const [a, b] = game.cats;
    Object.assign(a, { x: 50, y: 3, z: 1, mood: 'sit' });
    Object.assign(b, { x: 60, y: 0, z: 0, mood: 'backpack' });
    game.girl.backpack = [a.id, b.id];
    game.girl.facing = -1;
    world.update(0.1, false);
    expect(xyz(view(a.id).position)).toBe('50 3 1');
    expect(xyz(view(b.id).position)).toBe('60.42 2.05 0.622');
    expect(world.catTop(a.id)!.y).toBeCloseTo(3 + 1.5 * view(a.id).scaling.y);
  });

  it.each(['kitten', 'newCat'] as const)('appear at once after the event "%s"', (type) => {
    const before = cats().length;
    const cat = { ...game.cats[0], id: 999 };
    game.cats.push(cat);
    world.handleEvents([{ type, cat: 999 }]);
    expect(cats()).toHaveLength(before + 1);
  });
});

describe('what happens in the game', () => {
  /** Let events happen and tell which pieces fly around then. */
  function after(...events: GameEvent[]): string[] {
    world.handleEvents(events);
    return pieces();
  }

  beforeEach(() => {
    Object.assign(game.girl, { place: 'garden', x: 100, y: 1, z: 0, facing: 1 });
    Object.assign(game.cats[0], { x: 50, y: 3, z: 1, mood: 'sit', size: 1, growth: 1, plump: 0, dir: 1 });
    world.update(0, false);
  });

  it('shows hearts over the cat, more for more of them', () => {
    const { id } = game.cats[0];
    expect(after({ type: 'hearts', cat: id, count: 2 })).toEqual(Array(7).fill('heart 50 4.725 0.2'));
  });

  it('shows a cloud over squabbling cats', () => {
    expect(after({ type: 'squabble', cat: game.cats[0].id, with: 2 })).toEqual(Array(8).fill('dust 50 3.975 0.4'));
  });

  it('shows stars around the wand for magic', () => {
    const stars = after({ type: 'magic' } as GameEvent);
    expect(stars).toHaveLength(26);
    expect(new Set(stars.map((s) => s.split(' ').slice(1).join(' '))).size).toBe(1);
    world.update(0.1, false);
    expect(short(all(world.scene, 'shoulder')[1].rotation.z)).toBe(2.4);
  });

  it('shows hearts around the girl when she waves the feather', () => {
    expect(after({ type: 'feather' })).toEqual(Array(7).fill('heart 100 2.75 -0.8'));
    world.update(0.1, false);
    expect(short(all(world.scene, 'shoulder')[1].rotation.z)).toBe(2.4);
  });

  it('lets her throw a toy and pour into a bowl', () => {
    expect(after({ type: 'toyThrow' } as GameEvent)).toEqual([]);
    world.update(0.1, false);
    expect(short(all(world.scene, 'shoulder')[1].rotation.z)).toBe(2.4);
    world.update(1, false);
    world.update(0, false);
    expect(after({ type: 'bowlPlaced' } as GameEvent)).toEqual([]);
    world.update(0.35, false);
    expect(short(only(world.scene, 'girlBody').rotation.x)).toBe(0.6);
  });

  it('gives a cat a dish or a fish, but none when it eats from the kitchen bowl', () => {
    const cat = game.cats[0];
    Object.assign(cat, { dir: -1, size: 1.5 });
    const feed = (supply: string, fromBowl: boolean) => {
      world.handleEvents([{ type: 'feed', cat: cat.id, supply, fromBowl } as GameEvent]);
      return (all(world.scene, 'bowl') as InstancedMesh[]).filter((m) => m.name === 'bowl' && m.parent?.name === 'bowlNode').map((m) => m.sourceMesh.name);
    };
    expect(feed('food', true)).toEqual([]);
    expect(feed('food', false)).toEqual(['dish_merged']);
    expect(feed('treat', false)).toEqual(['dish_merged', 'fishBody_merged']);
    expect(all(world.scene, 'bowlNode').map((n) => xyz(n.position))).toEqual(['48.65 3 0.3', '48.65 3 0.3']);
  });

  it('shows a new coin, and lets it burst when she takes it', () => {
    const coin = game.pushCoin({ x: 10, y: 1, z: 2, place: 'garden' });
    const before = count('coinNode');
    world.handleEvents([{ type: 'coinSpawn', coin: coin.id }]);
    expect(count('coinNode')).toBe(before + 1);
    expect(after({ type: 'coin', coin: coin.id })).toEqual(Array(8).fill('star0 10 1 2'));
  });

  it('lets a cupboard sparkle when there was something in it', () => {
    expect(after({ type: 'search', spot: 'fridge', found: 0 })).toEqual([]);
    expect(after({ type: 'search', spot: 'nowhere', found: 1 } as never)).toEqual([]);
    const stars = after({ type: 'search', spot: 'fridge', found: 1 });
    expect(stars).toHaveLength(26);
    expect(stars[0]).toBe('star0 2002.2 2 0.4');
  });

  it('is not confused by cats and coins that are gone, or by events it need not show', () => {
    expect(
      after(
        ...([
          { type: 'hearts', cat: 999, count: 1 },
          { type: 'squabble', cat: 999, with: 1 },
          { type: 'feed', cat: 999, supply: 'food', fromBowl: false },
          { type: 'coinSpawn', coin: 999 },
          { type: 'coin', coin: 999 },
          { type: 'jump' },
        ] as GameEvent[]),
      ),
    ).toEqual([]);
    expect(count('bowlNode')).toBe(0);
    expect(all(world.scene, 'coin999')).toEqual([]);
  });
});

describe('every frame', () => {
  it('leaves a trail of sparkles while she flies, not more than 33 a second', () => {
    Object.assign(game.girl, { place: 'garden', x: 100, y: 5, z: 1 });
    world.update(0.02, false);
    expect(pieces()).toEqual([]);
    world.update(0.02, true);
    expect(pieces()).toEqual(['star2 100 5.589 0.7']);
    world.update(0.02, true);
    expect(pieces()).toHaveLength(1);
    world.update(0.02, true);
    expect(pieces()).toHaveLength(2);
  });

  it('lets cupboards with coins twinkle now and then, but only at home', () => {
    for (const id of Object.keys(game.spotCoins) as (keyof typeof game.spotCoins)[]) game.spotCoins[id] = 0;
    Object.assign(game.spotCoins, { fridge: 2, wardrobe: 1 });
    Object.assign(game.girl, { place: 'garden', x: 100, y: 0 });
    world.update(1, false);
    expect(pieces()).toEqual([]);
    Object.assign(game.girl, { place: 'house', x: 2020, y: 0 });
    world.update(0.01, false);
    expect(pieces()).toEqual(['star2 2002.2 2.744 0.6', 'star2 2043 2.744 0.6']);
    world.update(0.5, false);
    expect(pieces()).toHaveLength(2);
    world.update(0.5, false);
    expect(pieces()).toHaveLength(2);
  });

  it('keeps the kitchen, the toys, the clouds and the shopkeeper up to date', () => {
    world.update(0.25, false);
    expect(told).toEqual([
      'interior.setBowls [false,false]',
      'interior.setMeal [null]',
      'interior.setDeco [[]]',
      'shopInterior.tick [0.25]',
      'landscape.tick [0.25]',
    ]);
    game.kitchenBowl('milk').portions = 1;
    game.meal = 'kakao';
    game.wardrobe.deco.push('deco-bild');
    game.pushToy({ kind: 'yarn', x: 5, z: 0, place: 'garden' });
    told.length = 0;
    world.update(0.25, false);
    expect(told.slice(0, 3)).toEqual(['interior.setBowls [true,false]', 'interior.setMeal ["kakao"]', 'interior.setDeco [["deco-bild"]]']);
    expect(count('yarn')).toBe(1);
    game.kitchenBowl('milk').portions = 0;
    game.kitchenBowl('food').portions = 1;
    told.length = 0;
    world.update(0.25, false);
    expect(told[0]).toBe('interior.setBowls [false,true]');
  });

  it('moves the girl', () => {
    Object.assign(game.girl, { x: 70, y: 2, z: 1 });
    world.update(0.1, false);
    expect(xyz(only(world.scene, 'girl').position)).toBe('70 2 1');
  });
});

describe('new clothes', () => {
  it('are put on at once, and nothing happens when they are the same', () => {
    const before = only(world.scene, 'girl');
    world.refreshOutfit();
    expect(only(world.scene, 'girl')).toBe(before);
    Object.assign(game.girl, { x: 70, y: 2, z: 1 });
    game.wardrobe.look.freckles = true;
    world.refreshOutfit();
    expect(before.isDisposed()).toBe(true);
    expect(count('freckle')).toBe(6);
    expect(xyz(only(world.scene, 'girl').position)).toBe('70 2 1');
    const after = only(world.scene, 'girl');
    world.refreshOutfit();
    expect(only(world.scene, 'girl')).toBe(after);
  });
});
