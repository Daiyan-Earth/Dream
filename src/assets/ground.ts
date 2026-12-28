import * as THREE from 'three';
import type { WorldSpec } from '../types';
import { createStream } from '../world/rng';

// Pack road coverage, broken canopy shade and twin wheel tracks separately.
// The world-space lookup keeps the path continuous over coarse terrain triangles.
export function groundLayers(world: WorldSpec) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const ctx = canvas.getContext('2d')!;
  ctx.fillRect(0,0,2048,2048);
  ctx.translate(1024,1024);
  ctx.scale(2048/768,2048/768);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.globalCompositeOperation = 'lighter';
  for (const road of world.roads) {
    const line = (offset:number,width:number,color:string) => {
      ctx.beginPath();
      for (const p of road.points) ctx.lineTo(p.x-p.tz*offset,p.z+p.tx*offset);
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke();
    };
    line(0,road.width+0.75,'#420000');
    line(0,road.width,'#820000');
    line(0,road.width-0.44,'#420000');
    if (road.kind !== 'foot') {
      for (const d of [-1,1]) line(d*road.width*0.23,0.42,'#0000ce');
    }
  }
  // Feather the base of each structure in the same green channel as
  // canopy shade. The shader samples it both locally and toward the sun.
  for (const b of world.buildings) {
    if (b.kind === 'jetty') continue;
    ctx.save();
    ctx.translate(b.x, b.z);
    ctx.rotate(-b.yaw);
    ctx.fillStyle = '#003900';
    for (const pad of [0.2, 0.5, 0.85, 1.25]) {
      if (b.kind === 'windmill' || b.kind === 'fountain') {
        ctx.beginPath();
        ctx.arc(0, 0, b.width / 2 + pad, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-b.width / 2 - pad, -b.depth / 2 - pad,
          b.width + 2 * pad, b.depth + 2 * pad + (b.hasStall ? 1.8 : 0));
      }
    }
    ctx.restore();
  }
  for (const bed of world.dream.beds) {
    const shade = ctx.createRadialGradient(bed.x, bed.z, .87, bed.x, bed.z, 1.76);
    shade.addColorStop(0, '#00d000');
    shade.addColorStop(1, '#000000');
    ctx.fillStyle = shade;
    ctx.fillRect(bed.x - 1.8, bed.z - 1.8, 3.6, 3.6);
  }
  const rand = createStream(1,world.seed,'canopy shade');
  const willows = world.dream.sites.filter(s => s.kind === 'willow').map(s => ({
    ...s, crownRadius: 5.8 + s.variant * 0.55,
  }));
  for (const tree of [...world.trees, ...willows]) {
    const r = tree.crownRadius;
    for (let i=0;i<42;i++) {
      const x = tree.x + (tree.kind === 'hero_oak' ? 2.6 : 0) + rand.range(-1,1)*r;
      const z = tree.z + rand.range(-0.8,0.8)*r;
      ctx.fillStyle = '#005100';
      ctx.beginPath();
      ctx.ellipse(x,z,r*rand.range(0.18,0.6),r*rand.range(0.1,0.32),-0.46,0,Math.PI*2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = false;
  return tex;
}

// Seamless, layered filbert marks. Red = value, green = edge relief, blue = hue.
export function impasto(seed: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const c = canvas.getContext('2d')!;
  const rand = createStream(1, seed, 'pigment');
  c.fillStyle = '#808080';
  c.fillRect(0,0,512,512);
  for(let i=0;i<1800;i++) {
    const x = rand.next()*512, y = rand.next()*512;
    const angle = rand.range(-0.48,0.48) + Math.sin(y*Math.PI/128)*0.34;
    const w = rand.range(9,31), h = rand.range(2.5,8);
    const tone = Math.floor(rand.range(18,238));
    const hue = Math.floor(rand.next()*255);
    const bristles = Array.from({length:6},()=>rand.range(0.68,1.14));
    for(const dx of [0, x<40?512:-512]) for(const dy of [0,y<40?512:-512]) {
      if(x+dx < -40 || x+dx > 552 || y+dy < -40 || y+dy > 552) continue;
      c.save();
      c.translate(x+dx,y+dy);
      c.rotate(angle);
      c.fillStyle = 'rgb('+tone+',120,'+hue+')';
      c.beginPath();
      c.ellipse(0,0,w,h,0,0,Math.PI*2);
      c.fill();
      bristles.forEach((length,j)=>{
        c.fillStyle = 'rgb('+tone+','+(j%2?208:55)+','+hue+')';
        c.fillRect(-w*length,h*(j/3-0.84),w*(length+0.9),0.95);
      });
      c.restore();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}
