// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import type { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import '@babylonjs/core/Meshes/instancedMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { coat as coatOf } from '../core/cats';
import type { Cat } from '../core/game';
import { material } from './shapes';

/** Name, colour, shine and glow of one part's surface. */
type Tone = readonly [name: string, hex: string, spec: number, emissive: number];

const moulds = new WeakMap<Scene, Map<string, Mesh>>();

/** Every part is an instance of one hidden mould per shape and colour, so many cats need few draw calls. */
function cast(scene: Scene, name: string, tone: Tone, build: () => Mesh): InstancedMesh {
  let known = moulds.get(scene);
  if (!known) moulds.set(scene, (known = new Map<string, Mesh>()));
  const key = [name, ...tone].join('/');
  let mould = known.get(key);
  if (!mould) {
    mould = build();
    mould.name = `mould-${name}`;
    mould.material = material(scene, ...tone);
    mould.isVisible = false;
    mould.isPickable = false;
    // Parts are stretched unevenly; this makes the shader correct their normals.
    mould.scaling.y = 0.5;
    known.set(key, mould);
  }
  const source = mould;
  const part = source.createInstance(name);
  part.scaling.setAll(1);
  // The last part of its kind takes the mould with it, so nothing is left behind.
  part.onDisposeObservable.addOnce(() => {
    if (source.instances.length > 0) return;
    known.delete(key);
    source.dispose(false, true);
  });
  return part;
}

/** A round, friendly cat seen from the side, turned a little towards the camera. */
export class CatView {
  readonly root: TransformNode;
  private readonly body: TransformNode;
  private readonly head: TransformNode;
  private readonly legs: TransformNode[] = [];
  private readonly tail: TransformNode[] = [];
  private readonly eyes: InstancedMesh[] = [];
  private readonly torso: InstancedMesh;
  private readonly belly: InstancedMesh;
  private walk = Math.random() * 6;
  private yaw = 0.5;
  private time = Math.random() * 10;
  private blinkIn = 1 + Math.random() * 4;
  private happyBounce = 0;
  /** The coat this view was built with; a different coat needs a new view. */
  readonly coat: string;

  constructor(scene: Scene, cat: Cat, addCaster: (m: AbstractMesh) => void) {
    const coat = coatOf(cat.coat);
    this.coat = cat.coat;
    const fur: Tone = ['fur', coat.fur, 0.12, 0.1];
    const patch: Tone = ['patch', coat.patch, 0.12, 0.1];
    const pink: Tone = ['catPink', '#ff9fb8', 0.1, 0.25];
    const iris: Tone = ['iris', coat.eye, 0.6, 0.35];
    const pupil: Tone = ['catPupil', '#141018', 0.9, 0];
    const shine: Tone = ['catShine', '#ffffff', 0, 1];

    this.root = new TransformNode('cat', scene);
    this.root.scaling.setAll(cat.size * cat.growth * 1.05);
    this.body = new TransformNode('catBody', scene);
    this.body.parent = this.root;
    // Only the body and the head cast shadows: plenty for the look, and far fewer shadow draws.
    const add = (name: string, tone: Tone, build: () => Mesh, parent: TransformNode = this.body) => {
      const m = cast(scene, name, tone, build);
      m.parent = parent;
      if (name === 'catTorso' || name === 'catSkull') addCaster(m);
      return m;
    };

    const torso = (this.torso = add('catTorso', fur, () => MeshBuilder.CreateSphere('catTorso', { diameter: 1, segments: 16 }, scene)));
    torso.scaling.set(1.15, 0.62, 0.6);
    torso.position.y = 0.52;
    const belly = (this.belly = add('catBelly', patch, () => MeshBuilder.CreateSphere('catBelly', { diameter: 0.8, segments: 12 }, scene)));
    belly.scaling.set(1.1, 0.5, 0.62);
    belly.position.set(0.05, 0.42, 0);
    if (coat.spots) {
      const spot = add('spot', ['spot', coat.spots, 0.12, 0.08], () => MeshBuilder.CreateSphere('spot', { diameter: 0.5, segments: 10 }, scene));
      spot.scaling.set(1, 0.5, 0.9);
      spot.position.set(-0.25, 0.72, 0);
      const spot2 = add('spot2', patch, () => MeshBuilder.CreateSphere('spot2', { diameter: 0.42, segments: 10 }, scene));
      spot2.scaling.set(1, 0.5, 0.9);
      spot2.position.set(0.2, 0.74, -0.02);
    }

    for (const [x, z] of [
      [0.33, -0.16],
      [0.33, 0.16],
      [-0.33, -0.16],
      [-0.33, 0.16],
    ]) {
      const hip = new TransformNode('catHip', scene);
      hip.parent = this.body;
      hip.position.set(x, 0.42, z);
      add('catLeg', fur, () => MeshBuilder.CreateCylinder('catLeg', { height: 0.36, diameter: 0.15, tessellation: 8 }, scene), hip).position.y = -0.2;
      add('paw', patch, () => MeshBuilder.CreateSphere('paw', { diameter: 0.18, segments: 8 }, scene), hip).position.set(0.03, -0.38, 0);
      this.legs.push(hip);
    }

    // The tail is a chain of beads; each bead is a child of the last so it curls as a whole.
    let parent: TransformNode = this.body;
    for (let i = 0; i < 7; i++) {
      const seg = new TransformNode('tailSeg', scene);
      seg.parent = parent;
      if (i === 0) seg.position.set(-0.6, 0.6, 0);
      else seg.position.set(-0.03, 0.13, 0);
      add('tailBead', i === 6 ? patch : fur, () => MeshBuilder.CreateSphere('tailBead', { diameter: 0.17, segments: 8 }, scene), seg).scaling.setAll(
        1 - (i * 0.008) / 0.17,
      );
      this.tail.push(seg);
      parent = seg;
    }

    this.head = new TransformNode('catHead', scene);
    this.head.parent = this.body;
    this.head.position.set(0.58, 0.9, 0);
    const skull = add('catSkull', fur, () => MeshBuilder.CreateSphere('catSkull', { diameter: 0.66, segments: 16 }, scene), this.head);
    skull.scaling.set(1, 0.9, 1.05);
    const muzzle = add('muzzle', patch, () => MeshBuilder.CreateSphere('muzzle', { diameter: 0.3, segments: 10 }, scene), this.head);
    muzzle.scaling.set(0.7, 0.6, 1);
    muzzle.position.set(0.24, -0.1, 0);
    add('nose', pink, () => MeshBuilder.CreateSphere('nose', { diameter: 0.08, segments: 6 }, scene), this.head).position.set(0.33, -0.03, 0);
    for (const side of [-1, 1]) {
      const ear = add(
        'catEar',
        fur,
        () => MeshBuilder.CreateCylinder('catEar', { height: 0.26, diameterTop: 0, diameterBottom: 0.24, tessellation: 4 }, scene),
        this.head,
      );
      ear.position.set(0.02, 0.3, side * 0.17);
      ear.rotation.set(side * 0.35, Math.PI / 4, 0);
      const inner = add(
        'catEarIn',
        pink,
        () => MeshBuilder.CreateCylinder('catEarIn', { height: 0.16, diameterTop: 0, diameterBottom: 0.14, tessellation: 4 }, scene),
        this.head,
      );
      inner.position.set(0.07, 0.28, side * 0.16);
      inner.rotation.set(side * 0.35, Math.PI / 4, 0);

      const eye = new TransformNode('catEye', scene);
      eye.parent = this.head;
      eye.position.set(0.25, 0.05, side * 0.14);
      const white = add('iris', iris, () => MeshBuilder.CreateSphere('iris', { diameter: 0.15, segments: 10 }, scene), eye);
      white.scaling.set(0.6, 1.1, 1);
      const p = add('pupil', pupil, () => MeshBuilder.CreateSphere('pupil', { diameter: 0.09, segments: 8 }, scene), eye);
      p.scaling.set(0.5, 1.3, 0.6);
      p.position.x = 0.04;
      add('glint', shine, () => MeshBuilder.CreateSphere('glint', { diameter: 0.035, segments: 6 }, scene), eye).position.set(0.07, 0.03, -side * 0.02);
      this.eyes.push(white, p);
    }
  }

  /** Where hearts and the name label float above the cat, in world space. */
  top(): Vector3 {
    return this.root.position.add(new Vector3(0, 1.5 * this.root.scaling.y, 0));
  }

  dispose(): void {
    // Moulds that other cats still use stay, with their materials.
    this.root.dispose();
  }

  /** `packSlot` is the cat's place in the backpack (0, 1, 2), or -1 when it is not in there. */
  update(cat: Cat, dt: number, girlFacing: number, packSlot = -1): void {
    this.time += dt;
    const carried = cat.mood === 'carried';
    const packed = cat.mood === 'backpack' && packSlot >= 0;
    this.root.scaling.setAll(cat.size * cat.growth * 1.05 * (carried ? 0.85 : packed ? 0.5 : 1) * (1 + cat.plump * 0.12));
    // A well-fed cat is rounder round the middle.
    const p = cat.plump;
    this.torso.scaling.set(1.15 + p * 0.3, 0.62 + p * 0.18, 0.6 + p * 0.45);
    this.belly.scaling.set(1.1 + p * 0.3, 0.5 + p * 0.15, 0.62 + p * 0.45);
    if (carried) {
      // Snuggled in the girl's arms, in front of her chest.
      this.root.position.set(cat.x + girlFacing * 0.15, cat.y + 1.05, cat.z - 0.45);
    } else if (packed) {
      // Peeking out of the backpack on her back, side by side.
      const back = { x: -girlFacing * 0.56, z: 0.83 };
      const across = (packSlot - 1) * 0.3;
      this.root.position.set(cat.x + back.x * 0.75 + back.z * across * girlFacing, cat.y + 2.05, cat.z + back.z * 0.75 - back.x * across * 0.3);
    } else this.root.position.set(cat.x, cat.y, cat.z);
    const targetYaw = carried || packed ? (girlFacing > 0 ? 0.9 : Math.PI - 0.9) : cat.dir > 0 ? 0.55 : Math.PI - 0.55;
    this.yaw += (targetYaw - this.yaw) * Math.min(1, dt * 6);
    this.root.rotation.y = this.yaw;

    const playing = cat.mood === 'play' || cat.mood === 'toBowl' || cat.mood === 'toHide';
    const walking = cat.mood === 'walk' || playing;
    const happy = cat.mood === 'happy';
    const eating = cat.mood === 'eat';
    this.walk += walking ? dt * (playing ? 4 : cat.speed) * 7 : 0;
    const legPairs = [0, Math.PI, Math.PI, 0];
    this.legs.forEach((leg, i) => (leg.rotation.z = walking ? Math.sin(this.walk + legPairs[i]) * 0.5 : 0));

    this.happyBounce = happy ? this.happyBounce + dt * 14 : 0;
    const squabble = cat.mood === 'squabble';
    this.body.position.y = happy
      ? Math.abs(Math.sin(this.happyBounce)) * 0.12
      : squabble
        ? Math.abs(Math.sin(this.time * 18)) * 0.2
        : walking
          ? Math.abs(Math.sin(this.walk)) * 0.04
          : 0;
    this.head.rotation.x = happy ? Math.sin(this.happyBounce * 0.5) * 0.25 : Math.sin(this.time * 0.7) * 0.06;
    // Eating: head down into the bowl, bobbing.
    this.head.rotation.z = eating ? -0.7 + Math.sin(this.time * 9) * 0.08 : 0;
    if (carried) this.legs.forEach((leg, i) => (leg.rotation.z = (i < 2 ? 0.5 : -0.5) + Math.sin(this.time * 3 + i) * 0.1));

    // Tail: sways lazily, stands straight up when the cat is happy.
    this.tail.forEach((seg, i) => {
      const sway = Math.sin(this.time * (happy ? 7 : 2) - i * 0.6) * (happy ? 0.12 : 0.22);
      seg.rotation.z = (happy ? 0.05 : -0.18) + (i === 0 ? (happy ? 0.2 : 0.6) : 0);
      seg.rotation.x = sway;
    });

    // Happy cats squeeze their eyes shut; everyone blinks now and then.
    this.blinkIn -= dt;
    const blink = this.blinkIn < 0.12;
    if (this.blinkIn < 0) this.blinkIn = 1.5 + Math.random() * 4;
    for (const e of this.eyes) e.scaling.y = happy || eating ? 0.25 : blink ? 0.15 : e.name === 'pupil' ? 1.3 : 1.1;
  }
}
