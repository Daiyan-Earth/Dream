import { expect, it } from 'vitest';
import * as T from 'three';
import { generateWorld } from '../src/world/generate';
import { createClearanceIndex } from '../src/world/clearance';
import { createSharedPaintUniforms } from '../src/paint/shaders';
import { dreamRealm } from '../src/dream/realm';
import { buildCameraPresets } from '../src/game/engine';
import { REGRESSION_SEEDS, SEASONS } from '../src/types';

it('keeps the waterfall in the river and arch passages clear across seeds', { timeout: 20000 }, () => {
  for (const seed of REGRESSION_SEEDS) {
    const w = generateWorld(seed);
    const { sites, spring, wild } = w.dream;
    expect(sites.filter((p) => p.kind === 'gate')).toHaveLength(3);
    expect(sites.filter((p) => p.kind === 'willow')).toHaveLength(5);
    expect(wild.length).toBeGreaterThanOrEqual(2);
    expect(w.riverInfoAt(spring.x, spring.z).inWater).toBe(true);
    const clear = createClearanceIndex(w.colliders);
    for (const p of sites) {
      expect(w.roadInfoAt(p.x, p.z).factor).toBeLessThan(0.02);
      if (p.kind === 'gate') {
        expect(clear(p.x, p.z, 0.82)).toBe(true);
        expect(clear(p.x + 2.4, p.z)).toBe(false);
      } else expect(clear(p.x, p.z)).toBe(false);
    }
    expect(buildCameraPresets(w).map((p) => p.id)).toEqual(
      expect.arrayContaining(['Moonfall', 'DreamGate', 'StarGrove', 'SkyVillage']),
    );
  }
});
it(
  'reuses the same dream scene through weather and quality changes and releases it on reset',
  { timeout: 20000 },
  () => {
    const w = generateWorld(2718);
    expect(w.dream).toEqual(generateWorld(2718).dream);
    const u = createSharedPaintUniforms(),
      tex = new T.Texture(),
      group = new T.Group();
    const realm = dreamRealm(group, w, u, tex);
    const count = group.children.length;
    expect(group.getObjectByName('Moonfall')).toBeDefined();
    const camera = new T.Vector3(w.spawn.x, w.spawn.y + 2, w.spawn.z);
    const samples: number[] = [];
    for (const q of ['low', 'balanced', 'high'] as const) {
      realm.quality(q);
      for (const season of SEASONS) {
        u.uTime.value += 0.1;
        realm.season(season);
        realm.update(camera);
        expect(group.children).toHaveLength(count);
      }
      samples.push((group.getObjectByName('Moon mist and fireflies') as T.Points).geometry.drawRange.count);
    }
    expect(samples[2]).toBeGreaterThan(samples[1]);
    expect(samples[1]).toBeGreaterThan(samples[0]);
    group.traverse((m) => {
      if (m instanceof T.Mesh) {
        expect(m.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
        expect(m.matrix.elements.every(Number.isFinite)).toBe(true);
      }
    });
    realm.dispose();
    expect(group.children).toHaveLength(0);
    tex.dispose();
  },
);
