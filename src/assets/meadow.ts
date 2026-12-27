import * as THREE from 'three';
import type { QualityPreset } from '../types';

// Batches share immutable geometry/materials. Each cell owns just its instance
// buffers. Keep the same prefix on quality changes, scattered across each tile.
export function buildMeadow(group: THREE.Group, geometry: THREE.BufferGeometry,
  material: THREE.Material, data: number[], tileSize = 64) {
  const bins = new Map<string, number[]>();
  for (let i=0; i<data.length/16; i++) {
    const x = Math.floor(data[i*16+12]/tileSize);
    const z = Math.floor(data[i*16+14]/tileSize);
    const key = x + ',' + z;
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key)!.push(i);
  }
  const matrix = new THREE.Matrix4();
  const rank = (n:number) => Math.imul(n+1, 0x9e3779b1) >>> 0;
  const tiles = Array.from(bins, ([key,ids]) => {
    ids.sort((a,b) => rank(a)-rank(b));
    const mesh = new THREE.InstancedMesh(geometry, material, ids.length);
    mesh.name = 'meadow/' + key;
    ids.forEach((id,i) => mesh.setMatrixAt(i, matrix.fromArray(data, id*16)));
    mesh.computeBoundingSphere();
    mesh.boundingSphere!.radius += 1.5;
    group.add(mesh);
    return {mesh, ids};
  });
  return {
    recolor(get: (index:number) => THREE.Color) {
      for (const {mesh,ids} of tiles) {
        ids.forEach((id,i)=>mesh.setColorAt(i,get(id)));
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    },
    quality(preset: QualityPreset) {
      const fraction = preset === 'high' ? 1 : preset === 'low' ? 0.43 : 0.74;
      for (const {mesh,ids} of tiles) mesh.count = Math.ceil(ids.length*fraction);
    },
    update(eye: THREE.Vector3) {
      for (const {mesh} of tiles) {
        const sphere = mesh.boundingSphere!;
        mesh.visible = sphere.center.distanceToSquared(eye) <= (sphere.radius + 152)**2;
      }
    },
    dispose() {
      for (const {mesh} of tiles) {
        group.remove(mesh);
        mesh.dispose();
      }
    },
  };
}
