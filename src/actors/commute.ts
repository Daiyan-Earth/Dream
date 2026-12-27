import type { Season } from '../types';

type Point = { x: number; z: number };
type Clear = (x: number, z: number) => boolean;

export function onShift(role: string, hour: number, season: Season, phase: number) {
  const start = role === 'Baker' ? 5 : role === 'Angler' ? 5.5 : 6.75;
  const end = role === 'Baker' ? 15 : role === 'Shopkeeper' ? 20 : 18.5;
  const offset = Math.sin(phase) * 0.45;
  return hour >= start + offset && hour < end + offset - (season === 'winter' ? 1.25 : 0);
}

// One bounded flood per resident at generation time. Keep the closest
// reachable doorstep if the requested address is inside a generated wall.
export function commute(work: Point, home: Point, clear: Clear): Point[] {
  const span = Math.ceil(Math.hypot(home.x-work.x, home.z-work.z)) + 12;
  const width = span * 2 + 1;
  const parent = new Int32Array(width*width).fill(-1);
  const queue = new Int32Array(parent.length);
  const point = (i: number) => ({x:work.x+i%width-span, z:work.z+Math.floor(i/width)-span});
  let start = -1;
  for (let r=0; r<=10 && start<0; r++) {
    for (let j=-r; j<=r && start<0; j++) {
      for (let i=-r; i<=r; i++) {
        if (Math.max(Math.abs(i),Math.abs(j))===r && clear(work.x+i,work.z+j)) {
          start=(span+j)*width+span+i;
          break;
        }
      }
    }
  }
  if (start<0) return [];
  parent[start]=start;
  queue[0]=start;
  let best=start, distance=Infinity, tail=1;
  for (let head=0; head<tail; head++) {
    const id=queue[head], p=point(id);
    const d=Math.hypot(p.x-home.x,p.z-home.z);
    if (d<distance) { best=id; distance=d; }
    if (d<0.72) break;
    if (id%width===0 || id%width===width-1 || id<width || id>=parent.length-width) continue;
    for (const off of [1,-1,width,-width]) {
      const next=id+off;
      if (parent[next]!==-1) continue;
      const q=point(next);
      if (!clear(q.x,q.z) || !clear((p.x+q.x)/2,(p.z+q.z)/2)) continue;
      parent[next]=id;
      queue[tail++]=next;
    }
  }
  const path=[point(best)];
  while (best!==start) {
    best=parent[best];
    path.push(point(best));
  }
  return path.reverse();
}
