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
    const bands = visuals.group.children.filter((obj): obj is THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> =>
      obj instanceof THREE.Mesh && obj.name.startsWith('grass/'));
    expect(bands).toHaveLength(2);
    const counts = () => bands.map(b => b.geometry.instanceCount);
    const camera = new THREE.PerspectiveCamera(55, 1.7, 0.2, 1000);
    camera.position.set(world.spawn.x, world.spawn.y + 2, world.spawn.z);
    visuals.updateView(camera);
    const original = counts();
    for (const quality of ['low', 'high', 'balanced'] as const) {
      visuals.updateQuality(quality);
      visuals.updateView(camera);
      bands.forEach(({ geometry, material }, i) => {
        expect(geometry.instanceCount).toBeLessThan(material.uniforms.side.value ** 2);
        expect(geometry.instanceCount).toBeGreaterThan(0);
        if (quality === 'low') expect(geometry.instanceCount).toBeLessThan(original[i]);
        if (quality === 'high') expect(geometry.instanceCount).toBeGreaterThan(original[i]);
      });
    }
    expect(counts()).toEqual(original);
    const surface = bands[0].material.uniforms.surface.value;
    expect(surface).toBe(bands[1].material.uniforms.surface.value);
    expect(surface.image.data.every(Number.isFinite)).toBe(true);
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
