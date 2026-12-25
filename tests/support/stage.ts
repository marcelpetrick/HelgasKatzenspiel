// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/**
 * A stage for the 3D scene without a graphics card: Babylon's NullEngine computes everything (nodes,
 * meshes, materials) and only skips the drawing. The helpers turn a scene into short lines of text, so a
 * test can compare how something looks: every part, its place, size and colour.
 */
import { type Canvas, short } from './canvas';
import './quiet';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import type { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Node } from '@babylonjs/core/node';
import { Scene } from '@babylonjs/core/scene';

export function newScene(): Scene {
  const engine = new NullEngine();
  // Signs as sharp and as wide as WebGL 2 draws them; NullEngine alone behaves like a very old graphics card.
  engine.getCaps().maxTextureSize = 4096;
  Object.defineProperty(engine, 'needPOTTextures', { value: false });
  return new Scene(engine);
}

/** Collects the meshes that cast a shadow; `look` marks them. */
export class Shadows {
  readonly casters = new Set<Node>();
  readonly add = (mesh: Mesh): void => {
    this.casters.add(mesh);
  };
}

export const xyz = (v: Vector3): string => `${short(v.x)} ${short(v.y)} ${short(v.z)}`;
const hex = (color: Color3): string => color.toHexString().toLowerCase();

/** Everything about a node but its place: turn, scale, untransformed size, corners, material and flags. */
function shape(node: Node, shadows?: Shadows): string {
  if (!(node instanceof TransformNode)) return '';
  const parts: string[] = [];
  if (xyz(node.rotation) !== '0 0 0') parts.push(`turned ${xyz(node.rotation)}`);
  if (xyz(node.scaling) !== '1 1 1') parts.push(`scaled ${xyz(node.scaling)}`);
  if (node instanceof AbstractMesh) {
    if (node instanceof InstancedMesh) parts.push(`copy of ${node.sourceMesh.name}`);
    else {
      const { minimum, maximum } = node.getRawBoundingInfo().boundingBox;
      parts.push(`box ${xyz(minimum)} to ${xyz(maximum)}`, `${node.getTotalVertices()} corners`);
    }
    if (node.material) parts.push(node.material.name);
    if (shadows?.casters.has(node)) parts.push('casts');
    if (node.receiveShadows) parts.push('shaded');
    if (!node.isVisible) parts.push('invisible');
  }
  if (node.billboardMode !== 0) parts.push(`billboard ${node.billboardMode}`);
  if (!node.isEnabled(false)) parts.push('hidden');
  return parts.map((part) => `, ${part}`).join('');
}

/** The middle of many places and how far they spread, so moving any of them shows. */
function crowd(places: Vector3[]): string {
  const mean = (v: number[]) => v.reduce((sum, n) => sum + n, 0) / v.length;
  const spread = (v: number[]) => Math.sqrt(mean(v.map((n) => (n - mean(v)) ** 2)));
  const row = (of: (values: number[]) => number) => (['x', 'y', 'z'] as const).map((axis) => short(of(places.map((p) => p[axis])))).join(' ');
  return `around ${row(mean)}, spread ${row(spread)}, first ${xyz(places[0])}, last ${xyz(places[places.length - 1])}`;
}

/** Nodes and everything below them, one indented line each; five or more alike share one line. */
export function look(nodes: readonly Node[], shadows?: Shadows, depth = 0): string[] {
  const groups = new Map<string, TransformNode[]>();
  nodes.forEach((node, i) => {
    if (!(node instanceof TransformNode)) return;
    const key = node.getChildren(undefined, true).length > 0 ? String(i) : `${node.name}${shape(node, shadows)}`;
    groups.set(key, [...(groups.get(key) ?? []), node]);
  });
  const indent = '  '.repeat(depth);
  return [...groups].flatMap(([key, alike]) =>
    alike.length >= 5
      ? [`${indent}${alike.length} x ${key}, ${crowd(alike.map((n) => n.position))}`]
      : alike.flatMap((n) => [`${indent}${n.name} at ${xyz(n.position)}${shape(n, shadows)}`, ...look(n.getChildren(undefined, true), shadows, depth + 1)]),
  );
}

/** Colours and other settings of every material in the scene, one line for all that are the same. */
export function palette(scene: Scene): string[] {
  const lines = scene.materials.map((m) => {
    if (!(m instanceof StandardMaterial)) return m.name;
    const parts = [`${m.name}: ${hex(m.diffuseColor)}`, `glow ${hex(m.emissiveColor)}`, `shine ${hex(m.specularColor)} ${m.specularPower}`];
    if (m.alpha !== 1) parts.push(`alpha ${short(m.alpha)}`);
    if (!m.backFaceCulling) parts.push('both sides');
    if (m.twoSidedLighting) parts.push('lit from both sides');
    if (m.disableLighting) parts.push('unlit');
    if (!m.fogEnabled) parts.push('no fog');
    if (m.diffuseTexture) parts.push(`texture ${m.diffuseTexture.name} ${m.diffuseTexture.getSize().width}x${m.diffuseTexture.getSize().height}`);
    return parts.join(', ');
  });
  return [...new Set(lines)];
}

/** What was painted on the sign with this material. */
export function painting(scene: Scene, name: string): string[] {
  const material = scene.getMaterialByName(name) as StandardMaterial;
  return ((material.diffuseTexture as DynamicTexture).getContext().canvas as unknown as Canvas).painted;
}

/** All nodes and meshes with this name, in the order they were built. */
export function all(scene: Scene, name: string): TransformNode[] {
  return [...scene.transformNodes, ...scene.meshes].filter((n) => n.name === name);
}

export function only(scene: Scene, name: string): TransformNode {
  const found = all(scene, name);
  if (found.length !== 1) throw new Error(`there are ${found.length} nodes named ${name}`);
  return found[0];
}
