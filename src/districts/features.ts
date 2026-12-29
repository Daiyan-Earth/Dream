import { ring } from './roads';
export const vaults = [505, 563];
// Distances along each approach and offsets across it in metres. The renderer
// and navigation use the same list, including the openings between the ribs.
export type Feature = {
  kind: 'ice' | 'rib' | 'mesa' | 'fall' | 'gate' | 'bamboo' | 'cherry' | 'cap' | 'vent' | 'post';
  r: number;
  side: number;
  radius: number;
  height: number;
};
export function features(id: number) {
  const out: Feature[] = [];
  const put = (kind: Feature['kind'], r: number, side: number, radius: number, height: number) => {
    // Reserve clear space on both sides of the circular crossing.
    if (Math.abs(Math.hypot(r, side) - ring) > radius + 4.2) out.push({ kind, r, side, radius, height });
  };
  for (const sign of [-1, 1]) {
    switch (id) {
      case 1:
        for (let n = 0; n < 10; n++)
          put(
            'ice',
            478 + n * 12 + sign * 2,
            sign * (11 + 3 * Math.cos(n * 2)),
            3.7,
            13 + 9 * (1 + Math.sin(n * 1.72 + sign)),
          );
        break;
      case 2:
        for (let n = 0; n < 7; n++) put('rib', 486 + n * 5, sign * (6.9 + n * 0.37), 0.97, 10 + n * 1.45);
        for (let n = 0; n < 6; n++)
          put('mesa', 460 + 27 * n, sign * (26 + 6 * Math.sin(n * 5)), 9, 23 + 13 * Math.cos(n + sign));
        break;
      case 3:
        for (const r of [518, 550, 564, 581]) put('gate', r, sign * 4.15, 0.52, r === 518 ? 9 : 6);
        for (let n = 0; n < 55; n++)
          put('bamboo', 454 + 2.4 * n, sign * (6 + 5 * (1 + Math.sin(n * 2.63))), 0.34, 7 + 4 * Math.cos(n * 1.8));
        break;
      case 4:
        for (let n = 0; n < 13; n++)
          put(
            'cherry',
            472 + n * 9 + sign * 2,
            sign * (6.9 + 2.2 * Math.sin(n * 2 + sign)),
            0.83,
            7.5 + 2.7 * Math.sin(n * 1.12),
          );
        break;
      case 5:
        for (let n = 0; n < 17; n++)
          put(
            'cap',
            470 + n * 7 + sign * 2,
            sign * (11 + 4 * Math.sin(n * 1.8)),
            1.5,
            8 + 6 * Math.sin(n * 3.88 + sign),
          );
        for (let n = 0; n < 22; n++) put('post', 480 + n * 5, sign * 3.35, 0.19, 0.86);
        break;
      case 6:
        for (let n = 0; n < 32; n++)
          put(
            'vent',
            456 + n * 4 + sign * 2,
            sign * (12 + 5 * Math.sin(n * 0.71)),
            2.1,
            3 + Math.pow(1 + Math.cos(n * 0.67 + sign), 3) * 2.5,
          );
    }
  }
  if (id === 3) {
    put('fall', 523, 21, 9, 36);
    put('fall', 560, -18, 8, 25);
  }
  return out;
}
