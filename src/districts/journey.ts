import { bearing, routes, roadPoint } from './roads';
import type { Vec2, WorldSpec } from '../types';
import { dist, district, isles, realms } from './atlas';

// A separate seed-scoped journal preserves existing saves and share links.
export class Journey {
  open = false;
  target: number | null = null;
  seals = 0;
  last = -1;
  timer = 0;
  title = '';
  detail = '';
  private key: string;
  constructor(
    public world: WorldSpec,
    private preview = false,
  ) {
    this.key = 'dream:seals:1:' + world.seed;
    if (!preview)
      try {
        this.seals = Number(localStorage.getItem(this.key)) & 127;
      } catch {
        /* memory only */
      }
  }
  keep() {
    this.preview = false;
    try {
      this.seals |= Number(localStorage.getItem(this.key)) & 127;
      localStorage.setItem(this.key, String(this.seals));
    } catch {
      /* memory only */
    }
  }
  unlocked(id: number) {
    return !!(this.seals & (1 << id));
  }
  get count() {
    return realms.filter((_, i) => this.unlocked(i)).length;
  }
  get islands() {
    return isles.filter((q) => this.unlocked(q.key));
  }
  destination(id: number) {
    const site = this.world.dream.districts[id];
    const island = isles[id - realms.length];
    if (island && this.unlocked(island.key)) return { x: island.x, z: island.z + 13, yaw: Math.PI };
    if (!site) return null;
    if (!id) return this.world.spawn;

    return { ...site.arrival, yaw: bearing(id, routes[id][2]) };
  }
  update(pos: Vec2, dt: number) {
    this.timer = Math.max(0, this.timer - dt);
    const i = district(pos.x, pos.z),
      site = this.world.dream.districts[i],
      r = realms[i];
    const island = isles.find((s) => dist(pos, s) < 26);
    const zone = island ? 7 + isles.indexOf(island) : i;
    if (zone !== this.last) {
      if (i || this.last !== -1) {
        this.title = island?.name ?? r.name;
        this.detail = island ? 'Open the map to descend' : r.land + ' · ' + r.place;
        this.timer = 3.4;
      }
      this.last = zone;
    }
    if (dist(pos, site.seal) < 5) {
      if (this.target === i) this.target = null;
      if (!this.unlocked(i)) {
        this.seals |= 1 << i;
        if (!this.preview)
          try {
            localStorage.setItem(this.key, String(this.seals));
          } catch {
            /* memory only */
          }
        const sky = isles.find((q) => q.key === i);
        this.title = this.count === 7 ? 'All seven seals found' : r.place;
        this.detail = sky ? sky.name + ' unlocked · Open Map' : this.count + ' / 7 seals · ' + r.name;
        this.timer = 5;
        return true;
      }
    }
    return false;
  }
  guide(pos: Vec2, heading: number) {
    const here = district(pos.x, pos.z);
    const island = isles.find((s) => dist(pos, s) < 26);
    if (island) return island.name + ' · Map to return';
    const i = this.target ?? here;
    const site = this.world.dream.districts[i];
    if (!site || (this.target === null && (!here || this.unlocked(i)))) return realms[here].name;
    const d = dist(pos, site.seal);
    const radius = Math.hypot(pos.x, pos.z);
    // On a winding approach aim down the trail instead of through the scenery.
    let aim = site.seal;
    if (i && here === i && radius < 586 && dist(pos, roadPoint(i, radius)) < 14)
      aim = roadPoint(i, Math.min(586, radius + 14));
    const deg = (Math.atan2(aim.x - pos.x, pos.z - aim.z) * 180) / Math.PI - heading;
    const arrow = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][(Math.round(deg / 45) + 16) % 8];
    return arrow + ' ' + realms[i].place + ' · ' + Math.round(d) + ' m';
  }
}
