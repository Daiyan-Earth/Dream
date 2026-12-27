import { expect, it } from 'vitest';
import { Group, Vector3 } from 'three';
import { reach, pedalTarget } from '../src/actors/contact';

it('keeps both boots in pedal contact throughout a revolution', () => {
  const hip = new Group(), knee = new Group();
  hip.add(knee);
  knee.position.y=-0.39;
  for(const side of [-1,1]) for(let i=0;i<64;i++) {
    hip.position.set(side*0.105,-0.02,0);
    const target=pedalTarget(new Vector3(),side,i*Math.PI/32)
      .add(new Vector3(0,0.067-0.974,0.225-0.045));
    reach(hip,knee,target,new Vector3(side*0.1,0,1),0.415);
    expect(knee.localToWorld(new Vector3(0,-0.415,0)).distanceTo(target)).toBeLessThan(0.001);
  }
});
