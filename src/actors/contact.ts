import { Group, Vector3, Quaternion, MathUtils } from 'three';

// Reuse work vectors across the four chains in this single-threaded rig.
const down = new Vector3(0,-1,0);
const direction = new Vector3(), bend = new Vector3(), joint = new Vector3();
const undo = new Quaternion();

// Target and pole live in the parent space of the first joint. The modeled
// upper and lower segments both run along their local negative Y axis.
export function reach(first: Group, second: Group, end: Vector3, pole: Vector3, lower: number) {
  const upper = -second.position.y;
  direction.subVectors(end, first.position);
  const range = MathUtils.clamp(direction.length(),Math.abs(upper-lower)+1e-5,upper+lower-1e-5);
  direction.normalize();
  bend.copy(pole).addScaledVector(direction,-pole.dot(direction)).normalize();
  const along = (range*range + upper*upper - lower*lower)/(2*range);
  joint.copy(direction).multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,upper*upper-along*along)));
  first.quaternion.setFromUnitVectors(down,bend.copy(joint).normalize());
  undo.copy(first.quaternion).invert();
  second.quaternion.setFromUnitVectors(down,direction.multiplyScalar(range).sub(joint).normalize().applyQuaternion(undo));
}

export const crank = {x:0.135,y:0.3,z:-0.06,radius:0.16};
export function pedalTarget(out:Vector3,side:number,angle:number) {
  return out.set(side*crank.x,crank.y+side*crank.radius*Math.cos(angle),crank.z+side*crank.radius*Math.sin(angle));
}
