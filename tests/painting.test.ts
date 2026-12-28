import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { generateWorld } from '../src/world/generate';
import { createSharedPaintUniforms } from '../src/paint/shaders';
import { buildWorldVisuals } from '../src/paint/worldRenderer';

// Exercise real geometry and batching without requiring a Canvas2D implementation in Node.
vi.mock('../src/assets/ground', () => ({
  groundLayers: () => new THREE.Texture(),
  impasto: () => new THREE.Texture(),
}));

it('keeps crown lighting aligned and geometry reusable across seasons', { timeout: 20000 }, () => {
  const world = generateWorld(2718);
  const texture = new THREE.CanvasTexture({ width: 1, height: 1 } as HTMLCanvasElement);
  const visuals = buildWorldVisuals(world, {
    atlas: texture, brushGrain: texture, contactShadow: texture, softParticle: texture,
    rainStreak: texture, leafPetal: texture, birchBark: texture, pineBough: texture,
    lupineSpike: texture, fernFrond: texture, dispose() {},
  }, createSharedPaintUniforms());
  try {
    const canopy = visuals.group.children.find((child): child is THREE.InstancedMesh =>
      child instanceof THREE.InstancedMesh && child.geometry.hasAttribute('aCrownNormal'));
    if (!canopy) throw new Error('No instanced canopy');
    const normals = canopy.geometry.getAttribute('aCrownNormal');
    expect(normals.count).toBe(canopy.count);
    expect(canopy.count).toBeGreaterThan(0);
    const v = new THREE.Vector3();
    let minLength = Infinity;
    for (let i = 0; i < normals.count; i++) {
      minLength = Math.min(minLength, v.fromBufferAttribute(normals, i).lengthSq());
    }
    expect(minLength).toBeGreaterThan(0);
    const colors = canopy.instanceColor!;
    const autumn = colors.array.slice();
    for (const season of ['winter', 'spring', 'summer', 'autumn'] as const) {
      visuals.updateSeasonColors(season);
      expect(canopy.instanceColor).toBe(colors);
      expect(colors.array.every(Number.isFinite)).toBe(true);
      expect(colors.array.every((value, i) => value === autumn[i])).toBe(season === 'autumn');
    }
    expect(visuals.animated.windmillSails?.parent).toBeTruthy();
    expect(visuals.animated.fountainJet?.parent).toBeTruthy();
  } finally {
    visuals.dispose();
    texture.dispose();
  }
});
