import * as THREE from 'three';
import { createStream } from '../world/rng';

export interface PaintTextures {
  /** 3x2 brush atlas: R=coverage, G=streak variation, B=impasto relief */
  atlas: THREE.CanvasTexture;
  /** High-resolution seamless tileable directional brush stroke grain */
  brushGrain: THREE.CanvasTexture;
  /** Soft radial contact shadow decal texture */
  contactShadow: THREE.CanvasTexture;
  /** Smooth painterly radial puff sprite for snow, smoke, mist, and waterfall spray */
  softParticle: THREE.CanvasTexture;
  /** Soft tapered vertical streak sprite for rain */
  rainStreak: THREE.CanvasTexture;
  /** Organic pointed leaf / blossom petal silhouette for tumbling foliage particles */
  leafPetal: THREE.CanvasTexture;
  /** Pale cream birch bark with horizontal dark charcoal lenticels and mossy base */
  birchBark: THREE.CanvasTexture;
  /** Layered evergreen spruce/pine needle branch fan (R=alpha/coverage, G=needle shade, B=tip highlight) */
  pineBough: THREE.CanvasTexture;
  /** Tall alpine lupine spike (R=blossom alpha, G=leaf/stem alpha, B=shading) */
  lupineSpike: THREE.CanvasTexture;
  /** Graceful arched alpine fern frond (R=coverage, G=midrib/leaflet shade, B=tip highlight) */
  fernFrond: THREE.CanvasTexture;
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
  const rx = w * 0.4;
  const ry = h * 0.26;

  for (let i = 0; i < 70; i++) {
    const t = (i / 69) * 2 - 1;
    const by = cy + t * ry * 0.92;
    const edgeTaper = 1 - Math.abs(t) * 0.2;
    const len = rx * edgeTaper * rng.range(0.84, 1.06);
    const thick = rng.range(2.2, 5.4);
    const cov = Math.round(rng.range(190, 255));
    const strk = Math.round(rng.range(105, 248));
    const rel = Math.round(145 + (1 - Math.abs(t)) * 85 + rng.range(-22, 22));
    ctx.strokeStyle = `rgb(${cov}, ${strk}, ${Math.min(255, Math.max(0, rel))})`;
    ctx.lineWidth = thick;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - len + rng.range(-6, 6), by + rng.range(-2, 2));
    ctx.quadraticCurveTo(
      cx + rng.range(-8, 8),
      by + rng.range(-3.5, 3.5),
      cx + len + rng.range(-6, 6),
      by + rng.range(-2, 2),
    );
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
  for (let i = 0; i < 46; i++) {
    const t = (i / 45) * 2 - 1;
    if (rng.chance(0.16)) continue;
    const by = cy + t * ry;
    const len = rx * rng.range(0.55, 1.02);
    const cov = Math.round(rng.range(140, 250));
    const strk = Math.round(rng.range(85, 255));
    const rel = Math.round(rng.range(125, 245));
    ctx.strokeStyle = `rgb(${cov}, ${strk}, ${rel})`;
    ctx.lineWidth = rng.range(1.6, 3.9);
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
  // Lush fuller Ghibli-style overlapping scalloped leaf cloud silhouette
  for (let i = 0; i < 48; i++) {
    const a2 = rng.range(0, Math.PI * 2);
    const rad = Math.sqrt(rng.next()) * w * 0.28;
    const ox = cx + Math.cos(a2) * rad;
    const oy = cy + Math.sin(a2) * rad * 0.84;
    const ang = a2 * 0.35 + rng.range(-0.6, 0.6);
    const rx = w * rng.range(0.11, 0.21);
    const ry = h * rng.range(0.085, 0.16);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(ang);
    const cov = Math.round(rng.range(210, 255));
    const strk = Math.round(rng.range(110, 245));
    const rel = Math.round(100 + (1 - (oy - y) / h) * 140 + rng.range(-20, 20));
    ctx.fillStyle = `rgb(${cov}, ${strk}, ${Math.min(255, Math.max(0, rel))})`;
    ctx.beginPath();
    ctx.moveTo(-rx, 0);
    ctx.quadraticCurveTo(0, -ry * 1.45, rx, 0);
    ctx.quadraticCurveTo(0, ry * 1.45, -rx, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Sunlit crown impasto highlight arcs
  ctx.strokeStyle = 'rgb(255, 248, 255)';
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.2, cy - h * 0.16);
  ctx.quadraticCurveTo(cx, cy - h * 0.24, cx + w * 0.22, cy - h * 0.12);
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
  const baseY = y + h * 0.99;
  // Lush layered fan of 21 curved tapered alpine grass blades (dense low cushion + graceful sweeping tips)
  const blades = 15;
  for (let i = 0; i < blades; i++) {
    const isShort = i % 3 === 1;
    const u = (i / (blades - 1)) * 2 - 1;
    const bx = x + w * (0.5 + u * 0.42) + rng.range(-5, 5);
    const lean = u * w * rng.range(0.08, 0.19) + rng.range(-15, 28);
    const tipX = bx + lean;
    const tipY = isShort
      ? y + h * rng.range(0.32, 0.56) + Math.abs(u) * h * 0.08
      : y + h * rng.range(0.03, 0.30) + Math.abs(u) * h * 0.1;
    const midX = bx + lean * 0.34 + rng.range(-6, 6);
    const midY = (baseY + tipY) * 0.52;
    const halfBase = isShort ? rng.range(6, 10) : rng.range(4, 9);

    const cov = 254;
    const strk = Math.round(95 + (i / blades) * 150);
    const rel = Math.round(isShort ? 105 + rng.range(0, 35) : 145 + (1 - Math.abs(u)) * 100);
    ctx.fillStyle = `rgb(${cov}, ${strk}, ${Math.min(255, rel)})`;
    ctx.beginPath();
    ctx.moveTo(bx - halfBase, baseY);
    ctx.quadraticCurveTo(midX - halfBase, midY, tipX - 2, tipY);
    ctx.lineTo(tipX + halfBase*0.4,tipY+3);
    ctx.quadraticCurveTo(midX + halfBase * 0.38, midY, bx + halfBase, baseY);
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
  for (let i = 0; i < 42; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.next()) * w * 0.33;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r * 0.85;
    const rad = rng.range(6, 17);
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
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgb(128, 128, 128)';
  ctx.fillRect(0, 0, size, size);

  const rng = createStream(1, seed, 'brush_grain_tile_hi');

  // Broad underpainting directional washes
  for (let i = 0; i < 240; i++) {
    const sx = rng.range(0, size);
    const sy = rng.range(0, size);
    const len = rng.range(60, 150);
    const thick = rng.range(14, 34);
    const ang = rng.range(-0.16, 0.16);
    const val = Math.round(rng.range(85, 195));
    const streak = Math.round(rng.range(80, 210));
    const relief = Math.round(rng.range(90, 200));

    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        if (sx + ox * size < -160 || sx + ox * size > size + 160) continue;
        if (sy + oy * size < -160 || sy + oy * size > size + 160) continue;
        ctx.save();
        ctx.translate(sx + ox * size, sy + oy * size);
        ctx.rotate(ang);
        ctx.strokeStyle = `rgba(${val}, ${streak}, ${relief}, 0.34)`;
        ctx.lineWidth = thick;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-len * 0.5, 0);
        ctx.quadraticCurveTo(0, rng.range(-6, 6), len * 0.5, 0);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // Fine crisp bristle ridge strokes over top
  for (let i = 0; i < 720; i++) {
    const sx = rng.range(0, size);
    const sy = rng.range(0, size);
    const len = rng.range(28, 86);
    const thick = rng.range(2.6, 8.5);
    const ang = rng.range(-0.2, 0.2);
    const val = Math.round(rng.range(58, 232));
    const streak = Math.round(rng.range(48, 240));
    const relief = Math.round(rng.range(68, 238));

    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        if (sx + ox * size < -100 || sx + ox * size > size + 100) continue;
        if (sy + oy * size < -100 || sy + oy * size > size + 100) continue;
        ctx.save();
        ctx.translate(sx + ox * size, sy + oy * size);
        ctx.rotate(ang);
        ctx.strokeStyle = `rgba(${val}, ${streak}, ${relief}, 0.52)`;
        ctx.lineWidth = thick;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-len * 0.5, 0);
        ctx.quadraticCurveTo(0, rng.range(-3, 3), len * 0.5, 0);
        ctx.stroke();

        ctx.strokeStyle = `rgba(${Math.min(255, val + 34)}, ${Math.min(255, streak + 26)}, ${Math.min(255, relief + 42)}, 0.4)`;
        ctx.lineWidth = Math.max(1, thick * 0.24);
        ctx.beginPath();
        ctx.moveTo(-len * 0.44, -thick * 0.2);
        ctx.lineTo(len * 0.44, -thick * 0.14);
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
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.06, size / 2, size / 2, size * 0.48);
  g.addColorStop(0, 'rgba(26, 22, 42, 0.58)');
  g.addColorStop(0.5, 'rgba(32, 26, 52, 0.26)');
  g.addColorStop(1, 'rgba(32, 26, 52, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSoftParticleTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  // Layered painterly soft puffs so snow, smoke, mist, and waterfall spray are silky-round!
  const puffs = [
    { x: 0.5, y: 0.5, r: 0.44, a: 0.85 },
    { x: 0.42, y: 0.46, r: 0.3, a: 0.5 },
    { x: 0.58, y: 0.54, r: 0.3, a: 0.45 },
  ];
  for (const p of puffs) {
    const cx = p.x * size;
    const cy = p.y * size;
    const rad = p.r * size;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, `rgba(255, 255, 255, ${p.a})`);
    g.addColorStop(0.45, `rgba(255, 255, 255, ${p.a * 0.52})`);
    g.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createRainStreakTexture(): THREE.CanvasTexture {
  const w = 32;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(220, 238, 250, 0.0)');
  g.addColorStop(0.25, 'rgba(225, 240, 252, 0.45)');
  g.addColorStop(0.75, 'rgba(240, 248, 255, 0.92)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0.0)');

  const hg = ctx.createRadialGradient(w * 0.5, h * 0.6, 1, w * 0.5, h * 0.6, w * 0.42);
  hg.addColorStop(0, 'rgba(255, 255, 255, 1)');
  hg.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(w * 0.36, 0, w * 0.28, h);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = hg;
  ctx.save();
  ctx.scale(1, h / w);
  ctx.beginPath();
  ctx.arc(w * 0.5, w * 0.5, w * 0.44, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createLeafPetalTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const g = ctx.createLinearGradient(size * 0.1, size * 0.15, size * 0.9, size * 0.85);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
  g.addColorStop(0.55, 'rgba(242, 240, 236, 0.95)');
  g.addColorStop(1, 'rgba(218, 212, 205, 0.82)');

  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(size * 0.08, size * 0.5);
  ctx.quadraticCurveTo(size * 0.45, size * 0.12, size * 0.92, size * 0.5);
  ctx.quadraticCurveTo(size * 0.45, size * 0.88, size * 0.08, size * 0.5);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createBirchBarkTexture(seed: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rng = createStream(1, seed, 'birch_bark');

  // Warm parchment-ivory base with mossy root gradient near bottom
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#eae3d6');
  grad.addColorStop(0.75, '#ddd4c4');
  grad.addColorStop(1.0, '#5a5042');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical painted bark wash
  for (let i = 0; i < 90; i++) {
    const x = rng.range(0, w);
    ctx.fillStyle = rng.next() > 0.5 ? 'rgba(255,250,240,0.22)' : 'rgba(130,118,104,0.14)';
    ctx.fillRect(x, 0, rng.range(3, 12), h);
  }

  // Iconic horizontal dark charcoal birch lenticels & diamond knots
  for (let i = 0; i < 64; i++) {
    const lx = rng.range(0, w);
    const ly = rng.range(6, h - 22);
    const lw = rng.range(14, 58);
    const lh = rng.range(2.2, 6.5);
    ctx.fillStyle = i % 5 === 0 ? 'rgba(42, 36, 34, 0.85)' : 'rgba(62, 54, 48, 0.62)';
    ctx.beginPath();
    ctx.ellipse(lx, ly, lw * 0.5, lh * 0.5, rng.range(-0.04, 0.04), 0, Math.PI * 2);
    ctx.fill();
  }

  // Deep furrowed dark base band
  for (let i = 0; i < 18; i++) {
    const bx = rng.range(0, w);
    ctx.fillStyle = 'rgba(38, 34, 30, 0.72)';
    ctx.beginPath();
    ctx.ellipse(bx, h - rng.range(4, 24), rng.range(10, 28), rng.range(8, 20), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPineBoughTexture(seed: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const rng = createStream(1, seed, 'pine_bough');
  const cx = w * 0.5;

  // Draw lush radiating sub-twigs from stem base (bottom center) fanning out into a classic spruce bough
  const twigPairs = 11;
  for (let i = 0; i < twigPairs; i++) {
    const t = i / (twigPairs - 1); // 0 base -> 1 tip
    const baseY = h * (0.94 - t * 0.80);
    const spread = (1 - t * 0.78) * w * 0.44 + 14;
    for (const side of [-1, 1]) {
      const len = spread * rng.range(0.84, 1.08);
      const endX = cx + side * len;
      const endY = baseY - rng.range(10, 28) * (1 - t * 0.35);
      const needles = Math.round(10 + (1 - t) * 14);
      for (let j = 0; j < needles; j++) {
        const u = j / needles;
        const px = cx + (endX - cx) * u;
        const py = baseY + (endY - baseY) * u;
        const nLen = rng.range(14, 28) * (1 - u * 0.32) * (1 - t * 0.25);
        for (const ns of [-1, 1]) {
          const ang = Math.atan2(endY - baseY, endX - cx) + ns * rng.range(0.45, 1.05);
          const cov = 255;
          const shade = Math.round(70 + (t * 0.55 + u * 0.45) * 165 + rng.range(-18, 18));
          const tip = Math.round(Math.min(255, Math.max(0, 90 + (t * 0.4 + u * 0.6) * 165)));
          ctx.strokeStyle = `rgb(${cov}, ${Math.min(255, Math.max(40, shade))}, ${tip})`;
          ctx.lineWidth = rng.range(4.2, 7.6);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + Math.cos(ang) * nLen, py + Math.sin(ang) * nLen);
          ctx.stroke();
        }
      }
    }
  }
  // Dense central crown tip tuft
  for (let i = 0; i < 16; i++) {
    const ang = -Math.PI * 0.5 + rng.range(-0.68, 0.68);
    const len = rng.range(16, 40);
    ctx.strokeStyle = `rgb(255, ${Math.round(rng.range(180, 240))}, 240)`;
    ctx.lineWidth = rng.range(4.5, 8.0);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, h * 0.2);
    ctx.lineTo(cx + Math.cos(ang) * len, h * 0.2 + Math.sin(ang) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createLupineSpikeTexture(seed: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const rng = createStream(1, seed, 'lupine_spike');
  const cx = w * 0.5;

  // Channel convention: R = blossom mask, G = foliage/stem mask, B = shading/highlight
  // Draw green central stem
  ctx.strokeStyle = 'rgb(0, 255, 130)';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, h * 0.99);
  ctx.quadraticCurveTo(cx + 3, h * 0.62, cx, h * 0.16);
  ctx.stroke();

  // Radiating base leaves (distinct emerald foliage)
  for (let i = 0; i < 8; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const baseY = h * rng.range(0.68, 0.96);
    const len = rng.range(26, 48);
    const tipX = cx + side * len;
    const tipY = baseY - rng.range(18, 42);
    ctx.fillStyle = `rgb(0, 255, ${Math.round(rng.range(120, 210))})`;
    ctx.beginPath();
    ctx.moveTo(cx, baseY);
    ctx.quadraticCurveTo(cx + side * len * 0.52, baseY - rng.range(22, 34), tipX, tipY);
    ctx.quadraticCurveTo(cx + side * len * 0.45, baseY + 6, cx, baseY + 5);
    ctx.closePath();
    ctx.fill();
  }

  // Lush stacked whorled blossom florets tapering smoothly to the spire tip!
  const rows = 20;
  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1); // 0 bottom of bloom -> 1 spire tip
    const py = h * (0.64 - t * 0.58);
    const rowWidth = (1 - Math.pow(t, 1.35)) * w * 0.34 + 5;
    const florets = Math.max(2, Math.round(6 - t * 3.5));
    for (let f = 0; f < florets; f++) {
      const fu = florets === 1 ? 0 : (f / (florets - 1)) * 2 - 1;
      const fx = cx + fu * rowWidth * rng.range(0.75, 1.05);
      const fy = py + rng.range(-3, 3);
      const rx = rng.range(7.5, 12.0) * (1 - t * 0.38);
      const ry = rng.range(5.5, 9.0) * (1 - t * 0.32);
      const shade = Math.round(125 + t * 115 + rng.range(-20, 25));
      ctx.fillStyle = `rgb(255, 0, ${Math.min(255, Math.max(90, shade))})`;
      ctx.beginPath();
      ctx.ellipse(fx, fy, rx, ry, fu * 0.35 + rng.range(-0.2, 0.2), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createFernFrondTexture(seed: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const rng = createStream(1, seed, 'fern_frond');
  const cx = w * 0.5;

  // Central rachis stem
  ctx.strokeStyle = 'rgb(255, 120, 120)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx, h * 0.99);
  ctx.lineTo(cx, h * 0.04);
  ctx.stroke();

  const pairs = 15;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1);
    const py = h * (0.90 - t * 0.84);
    const env = Math.sin(Math.pow(t, 0.65) * Math.PI);
    const len = w * 0.44 * env + 7;
    for (const side of [-1, 1]) {
      const shade = Math.round(110 + t * 125 + rng.range(-15, 18));
      const tip = Math.round(Math.min(255, 130 + t * 125));
      ctx.fillStyle = `rgb(255, ${Math.min(255, Math.max(70, shade))}, ${tip})`;
      ctx.beginPath();
      ctx.moveTo(cx, py + 3);
      ctx.quadraticCurveTo(cx + side * len * 0.52, py - 9, cx + side * len, py - 14);
      ctx.quadraticCurveTo(cx + side * len * 0.55, py + 4, cx, py - 3);
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createPaintTextures(seed = 2718, maxAnisotropy = 4): PaintTextures {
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
  const softParticle = createSoftParticleTexture();
  const rainStreak = createRainStreakTexture();
  const leafPetal = createLeafPetalTexture();
  const birchBark = createBirchBarkTexture(seed + 99);
  birchBark.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  const pineBough = createPineBoughTexture(seed + 131);
  pineBough.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  const lupineSpike = createLupineSpikeTexture(seed + 173);
  lupineSpike.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  const fernFrond = createFernFrondTexture(seed + 211);
  fernFrond.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));

  return {
    atlas,
    brushGrain,
    contactShadow,
    softParticle,
    rainStreak,
    leafPetal,
    birchBark,
    pineBough,
    lupineSpike,
    fernFrond,
    dispose: () => {
      atlas.dispose();
      brushGrain.dispose();
      contactShadow.dispose();
      softParticle.dispose();
      rainStreak.dispose();
      leafPetal.dispose();
      birchBark.dispose();
      pineBough.dispose();
      lupineSpike.dispose();
      fernFrond.dispose();
    },
  };
}
