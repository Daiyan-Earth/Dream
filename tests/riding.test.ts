import { describe, expect, it } from 'vitest';
import { generateWorld, validateWorld } from '../src/world/generate';
import { createClearanceIndex } from '../src/world/clearance';
import { PaintedValleyEngine } from '../src/game/engine';

// Isolate the actual fixed-step bicycle logic from browser-only setup.
function ride() {
  const world = generateWorld(2718);
  const rider = Object.create(PaintedValleyEngine.prototype);
  Object.assign(rider, {
    world, obstacleFree: createClearanceIndex(world.colliders), audio: {unlock() {}},
    emitHud() {}, saveNow() {}, traveler: {...world.spawn, mode: 'foot'},
    bike: {...world.initialBike, speed: 0, leanAngle: 0, steerAngle: 0, wheelAngle: 0, pedalAngle: 0},
  });
  rider.triggerMountOrDismount();
  return rider;
}

describe('first ride', () => {
  it('mounts at spawn and slows before parking', () => {
    const r = ride();
    expect(r.traveler.mode).toBe('bike');
    r.bike.speed = 6;
    r.triggerMountOrDismount();
    expect(r.bike.speed).toBe(6);
    for (let i=0; i<60 && r.bike.mounted; i++) r.stepBicycle(1/60, {forward:1, right:0});
    expect(r.bike.speed).toBe(0);
    expect(r.traveler.mode).toBe('foot');
  });
  it('stays mounted if both exits are blocked, then uses the free side', () => {
    const r = ride();
    r.obstacleFree = () => false;
    r.triggerMountOrDismount();
    expect(r.bike.mounted).toBe(true);
    r.obstacleFree = (x:number) => x < r.bike.x;
    r.triggerMountOrDismount();
    expect(r.traveler.x).toBeLessThan(r.bike.x);
  });
  it('rejects a blocked cycle track even when the landmark graph is connected', () => {
    const w = generateWorld(2718);
    const p = w.roads[0].points[5];
    w.colliders.push({kind:'circle',radius:2,x:p.x,z:p.z});
    expect(validateWorld(w).valid).toBe(false);
  });
});
