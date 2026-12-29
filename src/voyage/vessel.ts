import * as T from 'three';
import { Paint, V, brass, cream, bark, sea, dreamMaterial } from '../dream/paint';
import type { PaintUniforms } from '../paint/shaders';
import type { TravelerState } from '../types';
import { Skywalk } from './sky';
import { waterY } from './basin';

export function hull() {
  const p = new Paint();
  for (let i = -10; i <= 10; i++) {
    const z = i * 0.214,
      width = 0.83 - 0.62 * Math.pow(i / 10, 4),
      lift = 0.42 * Math.pow(i / 10, 4);
    p.put('box', 0, 0.11 + lift, z, width * 2, 0.35, 0.24, i % 2 ? bark : 0x774433);
    for (const side of [-1, 1]) {
      p.put('box', width * side, 0.33 + lift, z, 0.12, 0.6, 0.24, sea);
      p.put('box', width * side, 0.66 + lift, z, 0.16, 0.08, 0.23, brass, 0.27);
    }
  }
  p.put('box', 0, 0.75, 0, 1.65, 0.16, 0.42, bark);
  p.put('pillar', 0, 1.19, 2.09, 0.046, 1.63, 0.046, bark);
  p.put('cap', 0, 1.84, 2.09, 0.29, 0.25, 0.29, brass);
  p.put('round', 0, 1.61, 2.09, 0.2, 0.28, 0.2, 0xffb43d, 1.74);
  return p;
}

export class Fleet {
  private mat;
  private boat;
  private wakes;
  private span: T.Mesh | null = null;
  constructor(
    private scene: T.Scene,
    u: PaintUniforms,
    grain: T.Texture,
  ) {
    this.mat = dreamMaterial(u, grain);
    this.boat = new T.Mesh(hull().finish(), this.mat);
    const p = new Paint();
    for (const k of [-1, 1]) {
      for (let j = 0; j < 25; j++)
        p.put('dab', k * (0.72 + j * 0.075), 0.1, -j * 0.28, 0.11, 0.046, 0.32, cream, 0.62, 2, 0, -k * 0.22);
    }
    this.wakes = new T.Mesh(p.finish(), this.mat);
    this.boat.add(this.wakes);
    for (const k of [-1, 1]) {
      const o = new Paint();
      o.line(new V(0.26 * k, 0.98, 0.18), new V(1.89 * k, 0.01, 0.18), 0.053, brass);
      o.put('dab', k * 1.8, 0.02, 0.18, 0.52, 0.08, 0.17, bark, 0, 0, 0, 0, -k * 0.57);
      const oar = new T.Mesh(o.finish(), this.mat);
      oar.userData.side = k;
      this.boat.add(oar);
    }
    scene.add(this.boat);
    this.boat.visible = false;
  }
  bridge(walk?: Skywalk) {
    if (this.span) {
      this.scene.remove(this.span);
      this.span.geometry.dispose();
      this.span = null;
    }
    if (walk) {
      this.span = new T.Mesh(walk.paint().finish(), this.mat);
      this.scene.add(this.span);
    }
  }
  update(t: TravelerState, time: number) {
    this.boat.visible = t.mode === 'boat';
    if (!this.boat.visible) return;
    const bob = 0.057 * Math.sin(time * 2.2);
    this.boat.position.set(t.x, waterY + bob, t.z);
    this.boat.rotation.set(0.017 * Math.sin(time * 1.5), t.yaw, 0.033 * Math.sin(time * 2.2), 'YXZ');
    this.wakes.visible = t.speed > 0.4;
    for (const m of this.boat.children)
      if (m.userData.side) m.rotation.y = Math.sin(t.stridePhase) * 0.48 * m.userData.side;
  }
  dispose() {
    this.bridge();
    this.scene.remove(this.boat);
    this.boat.traverse((m) => {
      if (m instanceof T.Mesh) m.geometry.dispose();
    });
    this.mat.dispose();
  }
}
