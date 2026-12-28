import { it, expect, vi } from 'vitest';
import * as T from 'three';
import { generateWorld } from '../src/world/generate';
import { createClearanceIndex } from '../src/world/clearance';
import { createSharedPaintUniforms } from '../src/paint/shaders';
import { oilFinish } from '../src/paint/finish';
import { drifts, groundCover } from '../src/dream/drifts';
import { market } from '../src/dream/market';
import { buildCameraPresets } from '../src/game/engine';

it('keeps the finish out of Low, reuses one copy and releases it after resize and quality changes', () => {
  const frames: T.FramebufferTexture[] = [];
  let width = 1024;
  const renderer = {
    getDrawingBufferSize: (s: T.Vector2) => s.set(width, 512),
    getPixelRatio: () => 1,
    copyFramebufferToTexture: (t: T.FramebufferTexture) => frames.push(t),
    render: vi.fn(),
  } as unknown as T.WebGLRenderer;
  const fx = oilFinish();
  fx.draw(renderer, 'low');
  expect(frames).toHaveLength(0);
  fx.draw(renderer, 'balanced');
  const release = vi.fn();
  frames[0].addEventListener('dispose', release);
  fx.draw(renderer, 'high');
  expect(frames[1]).toBe(frames[0]);
  width = 640;
  fx.draw(renderer, 'balanced');
  expect(release).toHaveBeenCalledTimes(1);
  expect(frames[2].image.width).toBe(640);
  frames[2].addEventListener('dispose', release);
  fx.draw(renderer, 'low');
  fx.dispose();
  expect(release).toHaveBeenCalledTimes(2);
  expect(renderer.render).toHaveBeenCalledTimes(3);
});

it(
  'grows repeatable flower and fern patches away from paths and keeps rushes on the shore',
  { timeout: 20000 },
  () => {
    const w = generateWorld(2718);
    const roots = [...drifts(w).values()].flat();
    const counts = [0, 0, 0];
    const free = createClearanceIndex(w.colliders);
    for (const [x, , z, , , type] of roots) {
      counts[type]++;
      if (Math.hypot(x - w.landmarks.mill_green.x, z - w.landmarks.mill_green.z) < 12.4)
        throw Error('Flowers in the square');
      if (!free(x, z, 0.26) || w.roadInfoAt(x, z).factor > 0.028) throw Error('Plant in a route or building');
      if (type === 2) {
        const water = w.riverInfoAt(x, z);
        if (water.distToEdge > 2.75 || water.depth > 0.14 || w.deckHeightAt(x, z) !== null)
          throw Error('Stray rush');
      }
    }
    expect(counts.every((n) => n > 150)).toBe(true);
    const group = new T.Group();
    const cover = groundCover(group, w, createSharedPaintUniforms());
    const tiles = group.children as T.Mesh<T.InstancedBufferGeometry>[];
    const first = tiles[0].geometry.attributes.root;
    expect([first.getX(0), first.getZ(0)]).toEqual([Math.fround(roots[0][0]), Math.fround(roots[0][2])]);
    const sample = () => tiles.reduce((n, m) => n + m.geometry.instanceCount, 0);
    cover.quality('low');
    expect(sample()).toBeLessThan(roots.length * 0.52);
    cover.quality('high');
    expect(sample()).toBe(roots.length);
    cover.update(new T.Vector3(10000, 0, 0));
    expect(tiles.some((m) => m.visible)).toBe(false);
    cover.dispose();
    expect(group.children).toHaveLength(0);
  },
);

it('keeps courtyard beds solid, clear of roads, and consistent with the built village', { timeout: 20000 }, () => {
  for (const seed of [0, 2718, 73021]) {
    const w = generateWorld(seed);
    const clear = createClearanceIndex(w.colliders);
    const names: string[] = [];
    market(w, (p, name) => {
      names.push(name);
      expect(p.positions.every(Number.isFinite)).toBe(true);
    });
    for (const b of w.buildings.filter((b) => b.hasStall)) {
      const dz = b.depth * 0.5 + 1.47;
      const counter = (dx: number) =>
        clear(
          b.x + dx * Math.cos(b.yaw) + dz * Math.sin(b.yaw),
          b.z - dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw),
          0.35,
        );
      expect(counter(0)).toBe(true);
      expect(counter(b.width * 0.2)).toBe(false);
    }
    expect(w.dream.beds.length).toBeGreaterThan(0);
    expect(names.filter((n) => n.startsWith('courtyard/'))).toHaveLength(w.dream.beds.length);
    expect(names).toContain('fountain-inlay');
    for (const bed of w.dream.beds) {
      expect(clear(bed.x, bed.z, 0)).toBe(false);
      expect(w.roadInfoAt(bed.x, bed.z).factor).toBeLessThan(0.02);
    }
    for (const b of w.buildings.filter((b) => b.hasStall)) expect(names).toContain('porch/' + b.id);
    expect(buildCameraPresets(w).some((v) => v.id === 'LanternCourt')).toBe(true);
  }
});
