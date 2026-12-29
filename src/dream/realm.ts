import { wonders } from '../districts/wonders';
import { monuments } from '../districts/monuments';
import { market } from './market';
import { groundCover } from './drifts';
import * as T from 'three';
import type { Season, QualityPreset, WorldSpec } from '../types';
import type { PaintUniforms } from '../paint/shaders';
import { dreamMaterial, seasons } from './paint';
import { gardens, type Patch } from './gardens';
import { skylands } from './skylands';
import { fauna } from './fauna';
import { keepers } from '../districts/keepers';
import { atmosphere } from './atmosphere';

export function dreamRealm(group: T.Group, w: WorldSpec, u: PaintUniforms, grain: T.Texture) {
  const mat = dreamMaterial(u, grain);
  const cover = groundCover(group, w, u);
  const patches: { m: T.Mesh; range: number }[] = [];
  const add: Patch = (p, name, range = Infinity) => {
    const m = new T.Mesh(p.finish(), mat);
    m.name = 'dream/' + name;
    patches.push({ m, range });
    group.add(m);
  };
  gardens(w, add);
  skylands(w, add);
  market(w, add);
  monuments(w, add);
  const residents=keepers(group,w,u,mat);
  const apparitions=wonders(group,w,u,mat);
  const life = fauna(group, w, u, mat),
    air = atmosphere(group, w, u);
  let factor = 1;
  return {
    season(s: Season) {
      mat.uniforms.season.value = seasons[s];
    },
    quality(q: QualityPreset) {
      factor = q === 'low' ? 0.69 : q === 'high' ? 1.32 : 1;
      air.quality(q);
      cover.quality(q);
    },
    update(eye: T.Vector3, hour=12, bell=0) {
      for (const { m, range } of patches) {
        const b = m.geometry.boundingSphere!;
        m.visible = b.center.distanceToSquared(eye) < (range * factor + b.radius) ** 2;
      }
      life.update(eye, factor, bell);
      residents.update(eye,factor,hour,bell);
      apparitions.update(eye,bell);
      cover.update(eye);
    },
    dispose() {
      residents.dispose();
      apparitions.dispose();
      life.dispose();
      cover.dispose();
      air.dispose();
      for (const { m } of patches) {
        group.remove(m);
        m.geometry.dispose();
      }
      mat.dispose();
    },
  };
}
