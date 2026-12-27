import * as THREE from 'three';
import type { TreeRecord } from '../types';

// All tapered segments of a bark family share one instance buffer. Local joints
// are measured in meters so horizontal limbs do not shrink with trunk radius.
export function woodlandSkeleton(trees: TreeRecord[], bark: THREE.Material, track: <T extends {dispose():void}>(v:T)=>T) {
  const matrices: THREE.Matrix4[] = [];
  const yAxis = new THREE.Vector3(0,1,0);
  const piece = (a:THREE.Vector3,b:THREE.Vector3,r:number) => {
    const d = b.clone().sub(a);
    const length = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(yAxis,d.normalize());
    matrices.push(new THREE.Matrix4().compose(a.clone().lerp(b,0.5),q,new THREE.Vector3(r,length+0.32*r,r)));
  };
  for (const tree of trees) {
    const {x,y,z,height:h,trunkRadius:r,crownRadius:c,yaw} = tree;
    const point = (height:number,angle:number,reach:number) => new THREE.Vector3(
      x+tree.leanX*h*height + Math.cos(angle)*reach,
      y+h*height,
      z+tree.leanZ*h*height + Math.sin(angle)*reach);
    const foot = new THREE.Vector3(x,y-0.45,z);
    const knee = point(0.24,yaw,r*0.52);
    const fork = point(0.46,yaw+2,r*0.34);
    piece(foot,knee,r*1.24);
    piece(knee,fork,r*0.87);
    const pine = tree.kind === 'spruce';
    piece(fork,point(pine?0.95:0.8,yaw+1,r),r*0.63);
    if (pine) continue;
    const n = tree.kind === 'birch' ? 4 : 5 + Math.floor(tree.colorOffset*3);
    for(let i=0; i<n; i++) {
      const a = yaw+i*2.4;
      const start = knee.clone().lerp(fork,0.52+0.45*Math.sin(a));
      const joint = point(0.5+0.04*Math.sin(a),a,c*0.38);
      const tip = point(0.67+0.065*Math.cos(a*2),a+0.22,c*0.74);
      piece(start,joint,r*0.47);
      piece(joint,tip,r*0.28);
      piece(joint,point(0.71,a-0.3,c*0.54),r*0.17);
      piece(tip,point(0.76,a+0.34,c*0.88),r*0.12);
      piece(point(0.064,a,0),new THREE.Vector3(x+Math.cos(a)*r*3.1,y-0.16,z+Math.sin(a)*r*3.1),r*0.54);
    }
  }
  const geo = track(new THREE.CylinderGeometry(0.57,1,1,6,1,false));
  const mesh = track(new THREE.InstancedMesh(geo,bark,matrices.length));
  matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));
  mesh.computeBoundingSphere();
  return mesh;
}
