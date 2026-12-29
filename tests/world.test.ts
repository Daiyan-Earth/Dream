import { ports } from '../src/voyage/basin';
import { describe, expect, it } from 'vitest';
import { generateWorld, validateWorld } from '../src/world/generate';
import { createClearanceIndex } from '../src/world/clearance';
import { normalizeSeed } from '../src/world/rng';
import { advanceClock, createDefaultEnvironment, formatClockTime } from '../src/environment/clock';
import { parseShareParams, validateSaveGame } from '../src/storage/save';
import { REGRESSION_SEEDS } from '../src/types';

describe('seed normalization', () => {
  it('normalizes 0, negatives, floats, max u32, and strings deterministically', () => {
    expect(normalizeSeed(0)).toBe(0);
    expect(normalizeSeed(4294967295)).toBe(4294967295);
    expect(normalizeSeed('2718')).toBe(2718);
    expect(normalizeSeed(2718.9)).toBe(2718);
    expect(normalizeSeed('painted')).toBe(normalizeSeed('painted'));
    expect(normalizeSeed('painted')).not.toBe(normalizeSeed('valley'));
  });
});

describe('procedural valley generation', () => {
  it('produces identical layout hashes for repeated runs of seed 2718', () => {
    const a = generateWorld(2718);
    const b = generateWorld(2718);
    expect(a.layoutHash).toBe(b.layoutHash);
    expect(a.terrainHeightAt(12, -34)).toBe(b.terrainHeightAt(12, -34));
    expect(a.spawn).toEqual(b.spawn);
  });

  it('produces visibly different layouts across distinct seeds', () => {
    const a = generateWorld(2718);
    const b = generateWorld(73021);
    expect(a.layoutHash).not.toBe(b.layoutHash);
    expect(a.landmarks.mill_green.x).not.toBeCloseTo(b.landmarks.mill_green.x, 1);
  });

  it('keeps bridge deck height strictly above terrain/water along span', () => {
    const w = generateWorld(2718);
    for (const br of w.bridges) {
      const deck = w.deckHeightAt(br.x, br.z);
      expect(deck).not.toBeNull();
      expect(deck!).toBeGreaterThan(br.riverY + 0.5);
      expect(w.surfaceHeightAt(br.x, br.z)).toBeCloseTo(deck!, 3);
    }
  });

  it('passes layout validation for all regression seeds', () => {
    for (const s of REGRESSION_SEEDS) {
      const report = validateWorld(generateWorld(s));
      expect(report.valid, `Seed ${s} failed: ${report.issues.join(', ')}`).toBe(true);
      expect(report.stats.landmarkCount).toBe(7);
      expect(report.stats.bridgeCount).toBeGreaterThanOrEqual(2);
      expect(report.stats.seatCount).toBeGreaterThanOrEqual(5);
    }
  });

  // Keep the same 100 worlds and report the affected batch on slower CI runners.
  it.each([0,10,20,30,40,50,60,70,80,90])('validates ten worlds from sample %i', { timeout: 30000 }, (start) => {
    for (let i = start; i < start + 10; i++) {
      const seed = i * 97 + 13;
      const world = generateWorld(seed);
      const free = createClearanceIndex(world.colliders);
      for (const port of ports) {
        for (const { x, z } of [port.entry, port.lift, port.ruin]) {
          expect(free(x, z, 0.55) && world.isWalkableWater(x, z), port.name + ' seed ' + seed).toBe(true);
        }
      }
      expect(world.colliders.filter(c => c.label === 'terrace_wall')).toHaveLength(world.terraces.length);
      for (const s of world.seats) {
        expect(free(s.x, s.z, 0.1), s.id).toBe(false);
        expect(free(s.exitX, s.exitZ, 0.48) && world.isWalkableWater(s.exitX, s.exitZ), s.id + seed).toBe(true);
        expect(free(s.approachX, s.approachZ, 0.48)).toBe(true);
      }
      const report = validateWorld(world);
      expect(report.valid, `Seed ${seed} failed: ${report.issues.join(', ')}`).toBe(true);
    }
  });
});

describe('environment collision coverage', () => {
  it('blocks every rendered fence segment and retaining wall', () => {
    const world = generateWorld(2718);
    const isClear = createClearanceIndex(world.colliders);

    expect(world.fences.length).toBeGreaterThan(0);
    for (const fence of world.fences) {
      const x = (fence.x1 + fence.x2) * 0.5;
      const z = (fence.z1 + fence.z2) * 0.5;
      expect(isClear(x, z), `Missing ${fence.kind} collider at ${x}, ${z}`).toBe(false);
    }

  });

  it('keeps the Lantern Oak spawn and parked bicycle clear of new props', () => {
    const world = generateWorld(2718);
    const isClear = createClearanceIndex(world.colliders);
    expect(isClear(world.spawn.x, world.spawn.z)).toBe(true);
    expect(isClear(world.initialBike.x, world.initialBike.z)).toBe(true);
  });
});

describe('actor-sized and swept collision geometry', () => {
  it('uses actor radius for circle and rotated-box clearance', () => {
    const index = createClearanceIndex([
      { kind: 'circle', x: 0, z: 0, radius: 0.5 },
      { kind: 'box', x: 8, z: 0, halfW: 0.2, halfD: 2, yaw: Math.PI / 2 },
    ]);
    expect(index(0.8, 0, 0.45)).toBe(false);
    expect(index(0.8, 0, 0.2)).toBe(true);
    expect(index(8, 0.8, 0.82)).toBe(false);
    expect(index(8, 1.2, 0.82)).toBe(true);
    // A circular actor near a box corner should not be rejected by an inflated AABB corner.
    expect(index(10.72, 0.72, 0.82)).toBe(true);
  });

  it('covers generated signposts, boulders, fences and retaining walls', () => {
    const world = generateWorld(2718);
    const isClear = createClearanceIndex(world.colliders);
    for (const fence of world.fences) {
      expect(isClear((fence.x1 + fence.x2) * 0.5, (fence.z1 + fence.z2) * 0.5, 0.45)).toBe(false);
    }
    for (const rock of world.rocks.filter((item) => !item.isRiver)) {
      expect(isClear(rock.x, rock.z, 0.45)).toBe(false);
    }
    expect(isClear(world.spawn.x, world.spawn.z, 0.48)).toBe(true);
    expect(isClear(world.initialBike.x, world.initialBike.z, 0.82)).toBe(true);
  });
});

describe('clock & share links & save validation', () => {
  it('wraps hours, days, and seasons cleanly across a full year', () => {
    const env = createDefaultEnvironment();
    env.season = 'spring';
    env.day = 0;
    env.hour = 0;
    // Advance 4 seasons * 3 days * 1920s per day
    const step = 1920; // 1 game day
    for (let d = 0; d < 12; d++) {
      advanceClock(env, step);
    }
    expect(env.season).toBe('spring');
    expect(env.day).toBe(0);
    expect(formatClockTime(16.5)).toBe('16:30');
  });

  it('parses valid share links and rejects invalid versions/seasons/hours', () => {
    const ok = parseShareParams('?v=1&seed=2718&season=winter&hour=22.5');
    expect(ok.error).toBeNull();
    expect(ok.params).toEqual({ version: 1, seed: 2718, season: 'winter', hour: 22.5 });

    expect(parseShareParams('?v=99&seed=2718').error).not.toBeNull();
    expect(parseShareParams('?v=1&seed=abc').error).not.toBeNull();
    expect(parseShareParams('?v=1&seed=2718&season=monsoon').error).not.toBeNull();
    expect(parseShareParams('?v=1&seed=2718&hour=25').error).not.toBeNull();
  });

  it('validates save records and rejects corrupted versions', () => {
    expect(validateSaveGame({ schemaVersion: 99 })).toBeNull();
    expect(validateSaveGame(null)).toBeNull();
    const valid = validateSaveGame({
      schemaVersion: 1,
      generatorVersion: 1,
      seed: 2718,
      traveler: { x: 0, y: 12, z: 150, yaw: 3, mode: 'foot', seatId: null, lastSafeX: 0, lastSafeY: 12, lastSafeZ: 150, lastSafeYaw: 3 },
      bike: { x: 2, y: 12, z: 148, yaw: 0 },
      environment: { season: 'autumn', day: 0, hour: 16, weather: 'clear', clockFrozen: false, auroraPreview: false },
      updatedAt: 1,
    });
    expect(valid).not.toBeNull();
    expect(valid?.seed).toBe(2718);
  });
});
