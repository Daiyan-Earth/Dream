/**
 * Deterministic unsigned 32-bit seed normalization, hashing, and PRNG streams.
 * Never depends on Math.random(), Date.now(), or frame order.
 */

export function normalizeSeed(raw: number | string | null | undefined): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return (Math.floor(raw) >>> 0);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^\d+$/.test(trimmed)) {
      const parsed = Number(trimmed);
      if (Number.isFinite(parsed)) {
        return (Math.floor(parsed) >>> 0);
      }
    }
    return hashString(trimmed);
  }
  return 2718;
}

export function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function mixHash(a: number, b: number): number {
  let h = (a ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (b >>> 0), 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

export interface RngStream {
  next(): number;
  range(min: number, max: number): number;
  int(minInclusive: number, maxInclusive: number): number;
  chance(probability: number): boolean;
  pick<T>(items: readonly T[]): T;
  sign(): number;
}

export function createMulberry32(seed: number): RngStream {
  let state = seed >>> 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1) >>> 0;
    t ^= t + (Math.imul(t ^ (t >>> 7), t | 61) >>> 0);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range(min: number, max: number): number {
      return min + (max - min) * next();
    },
    int(minInclusive: number, maxInclusive: number): number {
      if (maxInclusive <= minInclusive) return minInclusive;
      return minInclusive + Math.floor(next() * (maxInclusive - minInclusive + 1));
    },
    chance(probability: number): boolean {
      return next() < probability;
    },
    pick<T>(items: readonly T[]): T {
      return items[Math.floor(next() * items.length) % items.length];
    },
    sign(): number {
      return next() < 0.5 ? -1 : 1;
    },
  };
}

export function createStream(
  generatorVersion: number,
  seed: number,
  feature: string,
  featureId: string | number = 0,
): RngStream {
  let h = normalizeSeed(seed);
  h = mixHash(h, generatorVersion >>> 0);
  h = mixHash(h, hashString(feature));
  h = mixHash(h, typeof featureId === 'number' ? (featureId >>> 0) : hashString(featureId));
  return createMulberry32(h);
}

export function quantizeHash(values: number[]): string {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < values.length; i++) {
    const q = Math.round(values[i] * 100) | 0;
    h ^= q & 0xff;
    h = Math.imul(h, 16777619) >>> 0;
    h ^= (q >> 8) & 0xff;
    h = Math.imul(h, 16777619) >>> 0;
    h ^= (q >> 16) & 0xff;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
