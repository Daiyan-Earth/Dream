import { roadPoint, roadDistance, routes } from '../src/districts/roads';
import { expect, it, vi } from 'vitest';
import { generateWorld } from '../src/world/generate';
import { createClearanceIndex } from '../src/world/clearance';
import { axis, district, realms, ring, isles, profile } from '../src/districts/atlas';
import { Journey } from '../src/districts/journey';

it('keeps the seven districts, ring road, and seal approaches navigable', { timeout: 20000 }, () => {
  for (const seed of [2718, 57, 91302]) {
    const w = generateWorld(seed),
      clear = createClearanceIndex(w.colliders);
    const pass = (x: number, z: number) => clear(x, z, 0.82) && w.isWalkableWater(x, z);
    expect(w.size).toBe(1536);
    expect(new Set(realms.map((r) => r.place)).size).toBe(7);
    expect(w.dream.districts).toHaveLength(7);
    const terrain = new Set();
    for (const { id, seal, arrival } of w.dream.districts) {
      expect(district(arrival.x, arrival.z)).toBe(id);
      expect(pass(arrival.x, arrival.z)).toBe(true);
      expect(pass(seal.x, seal.z)).toBe(true);
      if (!id) continue;
      const off = axis(id + 0.22, 458);
      terrain.add(profile(off.x, off.z, seed).toFixed(3));
      expect(w.dream.scenery.some((p) => p.id === id)).toBe(true);
      for (let r = 410; r <= 586; r += 2) {
        const p = roadPoint(id, r);
        expect(roadDistance(p.x, p.z)).toBeLessThan(0.01);
        for (const side of [-1.9, 1.9]) {
          const edge = roadPoint(id, r, side);
          expect(pass(edge.x, edge.z), realms[id].name + ' verge ' + r).toBe(true);
        }
        expect(pass(p.x, p.z), realms[id].name + ' at ' + r).toBe(true);
      }
    }
    expect(terrain.size).toBe(6);
    expect(new Set(routes.slice(1).map((r) => r[2])).size).toBe(6);
    for (let i = 0; i < 720; i++) {
      const p = axis(1 + i / 120, ring);
      expect(pass(p.x, p.z)).toBe(true);
      expect(w.surfaceHeightAt(p.x, p.z)).toBeCloseTo(23, 3);
    }
  }
});
it('requires the right seal, keeps sky decks safe and isolates previews and seeds', () => {
  const memory = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => memory.get(k),
    setItem: (k: string, v: string) => memory.set(k, v),
  });
  try {
    const w = generateWorld(2718),
      book = new Journey(w, true);
    for (const [i, q] of isles.entries()) {
      expect(book.destination(i + 7)).toBeNull();
      book.target = q.key;
      expect(book.update(w.dream.districts[q.key].seal, 0.1)).toBe(true);
      expect(book.target).toBeNull();
      const p = book.destination(i + 7)!;
      expect(w.surfaceHeightAt(p.x, p.z)).toBe(q.y);
      expect(w.isWalkableWater(p.x, p.z)).toBe(true);
      expect(w.isWalkableWater(q.x + 25, q.z)).toBe(false);
    }
    expect(memory.size).toBe(0);
    book.keep();
    expect(new Journey(w).count).toBe(2);
    for (const s of w.dream.districts) {
      book.update(s.seal, 1);
      expect(book.update(s.seal, 1)).toBe(false);
    }
    expect(new Journey(w).count).toBe(7);
    expect(new Journey({ ...w, seed: 3 }).count).toBe(0);
  } finally {
    vi.unstubAllGlobals();
  }
});
