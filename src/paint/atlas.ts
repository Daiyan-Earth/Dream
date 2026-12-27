import * as THREE from 'three';
import { createStream } from '../world/rng';

export interface PaintTextures {
  /** 3x2 brush atlas: R=coverage, G=streak variation, B=impasto relief */
  atlas: THREE.CanvasTexture;
  /** Seamless tileable directional brush stroke grain for world-anchored projection */
  brushGrain: THREE.CanvasTexture;
  /** Soft radial contact shadow decal texture */
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function drawFlatBrush(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
) {
  const rng = createStream(1, seed, 'flat_brush');
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const rx = w * 0.39;
  const ry = h * 0.25;

  // Base loaded body
  for (let i = 0; i < 62; i++) {
    const t = (i / 61) * 2 - 1;
    const by = cy + t * ry * 0.92;
    const edgeTaper = 1 - Math.abs(t) * 0.22;
    const len = rx * edgeTaper * rng.range(0.84, 1.06);
    const thick = rng.range(2.2, 5.2);
    const cov = Math.round(rng.range(185, 255));
    const strk = Math.round(rng.range(100, 245));
    const rel = Math.round(140 + (1 - Math.abs(t)) * 85 + rng.range(-25, 25));
    ctx.strokeStyle = `rgb(${cov}, ${strk}, ${Math.min(255, Math.max(0, rel))})`;
    ctx.lineWidth = thick;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - len + rng.range(-6, 6), by + rng.range(-2, 2));
    ctx.quadraticCurveTo(cx + rng.range(-8, 8), by + rng.range(-3.5, 3.5), cx + len + rng.range(-6, 6), by + rng.range(-2, 2));
    ctx.stroke();
  }
}

function drawDryBristles(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
) {
  const rng = createStream(1, seed, 'dry_bristles');
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const rx = w * 0.4;
  const ry = h * 0.28;
  for (let i = 0; i < 42; i++) {
    const t = (i / 41) * 2 - 1;
    if (rng.chance(0.18)) continue; // split dry gaps
    const by = cy + t * ry;
    const len = rx * rng.range(0.5, 1.02);
    const cov = Math.round(rng.range(130, 245));
    const strk = Math.round(rng.range(80, 255));
    const rel = Math.round(rng.range(120, 240));
    ctx.strokeStyle = `rgb(${cov}, ${strk}, ${rel})`;
    ctx.lineWidth = rng.range(1.6, 3.8);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - len + rng.range(-10, 10), by + rng.range(-3, 3));
    ctx.lineTo(cx + len + rng.range(-10, 10), by + rng.range(-3, 3));
    ctx.stroke();
  }
}

function drawLeafDab(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
) {
  const rng = createStream(1, seed, 'leaf_dab');
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  for (let i = 0; i < 24; i++) {
    const ang = rng.range(-0.55, 0.55);
    const ox = cx + rng.range(-12, 12);
    const oy = cy + rng.range(-14, 14);
    const rx = w * rng.range(0.18, 0.31);
    const ry = h * rng.range(0.11, 0.2);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(ang);
    const cov = Math.round(rng.range(190, 255));
    const strk = Math.round(rng.range(115, 240));
    const rel = Math.round(rng.range(125, 250));
    ctx.fillStyle = `rgb(${cov}, ${strk}, ${rel})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Bright edge ridge paint
  ctx.strokeStyle = 'rgb(255, 250, 255)';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.22, cy - h * 0.08);
  ctx.quadraticCurveTo(cx, cy - h * 0.16, cx + w * 0.22, cy - h * 0.05);
  ctx.stroke();
}

function drawGrassCluster(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
) {
  const rng = createStream(1, seed, 'grass_cluster');
  const baseY = y + h * 0.88;
  const blades = 5;
  for (let i = 0; i < blades; i++) {
    const u = (i / (blades - 1)) * 2 - 1;
    const bx = x + w * (0.5 + u * 0.22) + rng.range(-5, 5);
    const tipX = bx + u * w * rng.range(0.16, 0.28) + rng.range(-8, 8);
    const tipY = y + h * rng.range(0.12, 0.34);
    const midX = (bx + tipX) * 0.5 + rng.range(-7, 7);
    const midY = (baseY + tipY) * 0.5;
    const halfBase = rng.range(7, 12);

    const cov = 250;
    const strk = Math.round(130 + (i / blades) * 110);
    const rel = Math.round(rng.range(160, 240));
    ctx.fillStyle = `rgb(${cov}, ${strk}, ${rel})`;
    ctx.beginPath();
    ctx.moveTo(bx - halfBase, baseY);
    ctx.quadraticCurveTo(midX - halfBase * 0.45, midY, tipX, tipY);
    ctx.quadraticCurveTo(midX + halfBase * 0.45, midY, bx + halfBase, baseY);
    ctx.closePath();
    ctx.fill();
  }
}

function drawScumble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
) {
  const rng = createStream(1, seed, 'scumble');
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  for (let i = 0; i < 38; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.next()) * w * 0.32;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r * 0.85;
    const rad = rng.range(6, 16);
    const cov = Math.round(rng.range(150, 250));
    const strk = Math.round(rng.range(90, 245));
    const rel = Math.round(rng.range(100, 245));
    ctx.fillStyle = `rgb(${cov}, ${strk}, ${rel})`;
    ctx.beginPath();
    ctx.ellipse(px, py, rad, rad * rng.range(0.55, 0.9), rng.range(0, Math.PI), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSnowMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
) {
  const rng = createStream(1, seed, 'snow_mark');
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  for (let i = 0; i < 18; i++) {
    const ox = cx + rng.range(-w * 0.24, w * 0.24);
    const oy = cy + rng.range(-h * 0.14, h * 0.14);
    const rx = w * rng.range(0.14, 0.25);
    const ry = h * rng.range(0.1, 0.17);
    const cov = Math.round(rng.range(215, 255));
    const strk = Math.round(rng.range(180, 255));
    const rel = Math.round(rng.range(190, 255));
    ctx.fillStyle = `rgb(${cov}, ${strk}, ${rel})`;
    ctx.beginPath();
    ctx.ellipse(ox, oy, rx, ry, rng.range(-0.25, 0.25), 0, Math.PI * 2);
    ctx.fill();
  }
}

function createTileableBrushGrain(seed: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgb(128, 128, 128)';
  ctx.fillRect(0, 0, size, size);

  const rng = createStream(1, seed, 'brush_grain_tile');

  // Layered tile-wrapped horizontal directional oil strokes
  for (let i = 0; i < 420; i++) {
    const sx = rng.range(0, size);
    const sy = rng.range(0, size);
    const len = rng.range(24, 78);
    const thick = rng.range(3.5, 11);
    const ang = rng.range(-0.18, 0.18);
    const val = Math.round(rng.range(60, 230));
    const streak = Math.round(rng.range(45, 240));
    const relief = Math.round(rng.range(70, 235));

    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        ctx.save();
        ctx.translate(sx + ox * size, sy + oy * size);
        ctx.rotate(ang);
        ctx.strokeStyle = `rgba(${val}, ${streak}, ${relief}, 0.58)`;
        ctx.lineWidth = thick;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-len * 0.5, 0);
        ctx.quadraticCurveTo(0, rng.range(-2.5, 2.5), len * 0.5, 0);
        ctx.stroke();

        // Fine inner bristle highlight
        ctx.strokeStyle = `rgba(${Math.min(255, val + 32)}, ${Math.min(255, streak + 24)}, ${Math.min(255, relief + 40)}, 0.45)`;
        ctx.lineWidth = Math.max(1, thick * 0.28);
        ctx.beginPath();
        ctx.moveTo(-len * 0.42, -thick * 0.18);
        ctx.lineTo(len * 0.42, -thick * 0.12);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.48);
  g.addColorStop(0, 'rgba(30, 26, 46, 0.56)');
  g.addColorStop(0.55, 'rgba(36, 30, 56, 0.24)');
  g.addColorStop(1, 'rgba(36, 30, 56, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createPaintTextures(seed = 2718, maxAnisotropy = 4): PaintTextures {
  // 3x2 atlas (768 x 512), each cell 256 x 256 with generous padding for mipmaps
  const cols = 3;
  const rows = 2;
  const cellW = 256;
  const cellH = 256;
  const canvas = document.createElement('canvas');
  canvas.width = cols * cellW;
  canvas.height = rows * cellH;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgb(0, 0, 0)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  drawFlatBrush(ctx, 0, 0, cellW, cellH, seed + 1);
  drawDryBristles(ctx, cellW, 0, cellW, cellH, seed + 2);
  drawLeafDab(ctx, cellW * 2, 0, cellW, cellH, seed + 3);
  drawGrassCluster(ctx, 0, cellH, cellW, cellH, seed + 4);
  drawScumble(ctx, cellW, cellH, cellW, cellH, seed + 5);
  drawSnowMark(ctx, cellW * 2, cellH, cellW, cellH, seed + 6);

  const atlas = new THREE.CanvasTexture(canvas);
  atlas.wrapS = THREE.ClampToEdgeWrapping;
  atlas.wrapT = THREE.ClampToEdgeWrapping;
  atlas.colorSpace = THREE.NoColorSpace;
  atlas.generateMipmaps = true;
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.magFilter = THREE.LinearFilter;
  atlas.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  atlas.needsUpdate = true;

  const brushGrain = createTileableBrushGrain(seed + 42);
  brushGrain.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));

  const contactShadow = createContactShadowTexture();

  return {
    atlas,
    brushGrain,
    contactShadow,
    dispose: () => {
      atlas.dispose();
      brushGrain.dispose();
      contactShadow.dispose();
    },
  };
}
