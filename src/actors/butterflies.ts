import * as THREE from 'three';
import type { PaintUniforms } from '../paint/shaders';
import type { Season } from '../types';

export function butterflySeason(season: Season, daylight: number, rain: number) {
  return (season === 'spring' || season === 'summer') && daylight > 0.48 && rain < 0.25;
}

// Hinged pairs of wings. One shared draw call for the visible flower patches.
export function butterflies(group: THREE.Group, u: PaintUniforms) {
  const geometry = new THREE.BufferGeometry();
  const vertices: number[] = [], colors: number[] = [];
  const contour = [[0,-0.04],[0.08,-0.074],[0.096,-0.05],[0.065,0.005],
    [0.076,0.038],[0.059,0.064],[0,0.023]];
  contour.forEach(([x,z],i) => {
    const [nx,nz] = contour[(i+1)%contour.length];
    vertices.push(0.026,0,0, x,0,z, nx,0,nz);
    colors.push(1,1,1, 0.36,0.23,0.25, 0.76,0.65,0.55);
  });
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const material = new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
  const mesh = new THREE.InstancedMesh(geometry,material,48);
  mesh.name = 'meadow butterflies';
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  group.add(mesh);
  const wing = new THREE.Object3D();
  const honey = new THREE.Color('#ffbc39'), ivory = new THREE.Color('#fffad8');
  return {
    begin(season: Season) {
      mesh.count = 0;
      mesh.visible = butterflySeason(season,u.uDaylight.value,u.uRainAmount.value);
    },
    visit(x:number,y:number,z:number,eye:THREE.Vector3) {
      if (!mesh.visible || mesh.count >= mesh.instanceMatrix.count) return;
      const d2 = (x-eye.x)**2 + (z-eye.z)**2;
      if (d2 > 22**2) return;
      const phase = x*2.7 + z*1.8;
      if (Math.sin(phase) < 0.28) return;
      const time = u.uTime.value, t = time*1.35 + phase;
      const lift = 1 - THREE.MathUtils.smoothstep(Math.hypot(x-u.uContact.value.x,z-u.uContact.value.y),0.5,2.6);
      const radius = 0.48 + 0.32*Math.cos(t*0.56);
      wing.position.set(x+radius*Math.sin(t), y+0.88+lift*0.72+0.25*Math.sin(2.1*t),z+radius*Math.cos(t));
      const flap = 0.46 + 0.84*Math.sin(time*34+phase+Math.sin(t)*2);
      const size = (1-THREE.MathUtils.smoothstep(d2,14**2,22**2))*1.12;
      for (const sign of [-1,1]) {
        wing.scale.set(sign*size,size,size);
        wing.rotation.set(0.23*Math.sin(t),t+Math.PI/2,sign*flap,'YXZ');
        wing.updateMatrix();
        mesh.setMatrixAt(mesh.count,wing.matrix);
        mesh.setColorAt(mesh.count++,Math.cos(phase)>0 ? honey : ivory);
      }
    },
    finish() {
      mesh.visible = mesh.count>0;
      if (mesh.visible) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor!.needsUpdate = true;
      }
    },
    dispose() {
      group.remove(mesh);
      mesh.dispose();
      material.dispose();
      geometry.dispose();
    }
  };
}
