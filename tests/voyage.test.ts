import { Vector3 } from 'three';
import { PaintedValleyEngine } from '../src/game/engine';
import { it, expect, vi } from 'vitest';
import { Journey } from '../src/districts/journey';
import { generateWorld } from '../src/world/generate';
import { createClearanceIndex } from '../src/world/clearance';
import { Cruise, ports, waterY, riverPoint, dockAt, distance, bankSafe, channel } from '../src/voyage/basin';
import { Skywalk } from '../src/voyage/sky';
import { district } from '../src/districts/atlas';
import { roadPoint } from '../src/districts/roads';
it(
  'has seven dry harbors, boat clearance across the entire river and six deck crossings',
  { timeout: 30000 },
  () => {
    for (const seed of [2718, 57, 91302]) {
      const w = generateWorld(seed),
        clear = createClearanceIndex(w.colliders);
      const crossed = new Set();
      for (let i = 0; i < 1800; i++) {
        for (const offset of [0, 6, -6]) {
          const p = riverPoint((i * Math.PI) / 900, offset);
          const bed = w.terrainHeightAt(p.x, p.z);
          expect(bed, JSON.stringify({ seed, i, offset, p })).toBeLessThan(waterY - 0.2);
          if (!offset) crossed.add(district(p.x, p.z));
        }
      }
      expect(crossed.size).toBe(7);
      for (const p of ports) {
        expect(district(p.entry.x, p.entry.z), p.name).toBe(p.id);
        for (let out = 10; out <= 39; out++) {
          const q = p.point(out);
          expect(clear(q.x, q.z, 0.61) && bankSafe(q.x, q.z), p.name + out).toBe(true);
          expect(w.surfaceHeightAt(q.x, q.z)).toBeGreaterThan(waterY);
        }
        if (p.id)
          for (let r = 370; r <= 450; r++) {
            const q = roadPoint(p.id, r);
            expect(w.isWalkableWater(q.x, q.z) && clear(q.x, q.z, 0.8), p.name + r).toBe(true);
            expect(w.surfaceHeightAt(q.x, q.z)).toBeGreaterThan(20);
          }
      }
    }
  },
);
it('sails both ways and can dock at every stop', () => {
  for (const direction of [-1, 1]) {
    const c = new Cruise(ports[0].a),
      visited = new Set<number>();
    for (let j = 0; j < 18000; j++) {
      const p = c.step(1 / 60, direction, Math.sin(j / 80));
      const stop = dockAt(c.angle);
      if (stop) visited.add(stop.id);
      if (j % 60 === 0) expect(Math.abs(channel(p.x, p.z)!.d)).toBeLessThan(10);
    }
    expect(visited.size).toBe(7);
  }
});
it('keeps each sky crossing above ground, walkable, and connected to the island', () => {
  const w = generateWorld(2718);
  for (const port of ports) {
    const s = new Skywalk(w, port.id);
    let p = s.at(0);
    for (let j = 0; j < s.length - s.end.r + 2; j++) {
      p = s.move(p, Math.sin(s.yaw), Math.cos(s.yaw));
      expect(p.y, port.name + ' ' + j).toBeGreaterThan(w.terrainHeightAt(p.x, p.z));
    }
    expect(distance(p, s.end), port.name).toBeLessThan(s.end.r);
    for (let i = 0; i < 100; i++) p = s.move(p, Math.cos(s.yaw), -Math.sin(s.yaw));
    expect(distance(p, s.end)).toBeLessThan(s.end.r);
  }
});

it('keeps a clear passage to each inscription and records discoveries only for the saved seed', () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k),
    setItem: (k: string, v: string) => store.set(k, v),
  });
  try {
    const w = generateWorld(57),
      clear = createClearanceIndex(w.colliders);
    const j = new Journey(w, true);
    for (const p of ports) {
      for (let d = 37; d <= 49; d++) {
        const q = p.point(d, -27);
        expect(clear(q.x, q.z, 0.5) && w.isWalkableWater(q.x, q.z), p.name + d).toBe(true);
      }
      expect(j.update(p.ruin, 0.02)).toBe(true);
      expect(j.update(p.ruin, 0.02)).toBe(false);
    }
    expect(store.size).toBe(0);
    j.keep();
    expect(new Journey(w).echoCount).toBe(7);
    expect(new Journey({ ...w, seed: 58 }).echoCount).toBe(0);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('hands off between the pier, skiff, bridge, island, and bicycle using the in-game action', () => {
  const world = generateWorld(2718);
  const g = Object.assign(Object.create(PaintedValleyEngine.prototype), {
    world,
    journey: new Journey(world, true),
    fleet: { bridge() {} },
    audio: { wonder() {}, unlock() {} },
    camera: { position: new Vector3() },
    camCurTarget: new Vector3(),
    camCurPos: new Vector3(),
    camCurLook: new Vector3(),
    setPaused() {},
    emitHud() {},
    saveNow() {},
    obstacleFree: createClearanceIndex(world.colliders),
  });
  g.travelPort(3);
  expect(g.harborAction()).toBe('Board');
  g.triggerSitOrStand();
  const input = { forward: 1, right: 0, brake: false, run: true };
  expect(g.traveler.mode).toBe('boat');
  for (let frame = 0; frame < 3000; frame++) {
    g.stepTrip(1 / 60, input);
    if (g.harborAction() === 'Land' && g.routeHint() === ports[4].name) break;
  }
  expect(g.routeHint()).toBe(ports[4].name);
  g.triggerSitOrStand();
  expect(g.traveler.mode).toBe('foot');
  expect(distance(g.traveler, ports[4].entry)).toBeLessThan(0.01);
  Object.assign(g.traveler, ports[4].lift);
  expect(g.harborAction()).toBe('Ascend');
  g.triggerSitOrStand();
  expect(g.traveler.mode).toBe('sky');
  for (let i = 0; i < 2000; i++) g.stepTrip(1 / 60, input);
  expect(g.routeHint()).toContain('Arrived');
  g.triggerSitOrStand();
  expect(g.traveler.mode).toBe('foot');
  expect(distance(g.traveler, g.bike)).toBeLessThan(2);
  g.triggerMountOrDismount();
  expect(g.traveler.mode).toBe('bike');
});
