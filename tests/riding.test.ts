import { roadPoint, roadDistance } from '../src/districts/roads';
import { Journey } from '../src/districts/journey';
import { REGRESSION_SEEDS, type WorldSpec } from "../src/types";
import { describe, expect, it } from 'vitest';
import { generateWorld, validateWorld } from '../src/world/generate';
import { createClearanceIndex } from '../src/world/clearance';
import { PaintedValleyEngine } from '../src/game/engine';

// Isolate the actual fixed-step bicycle logic from browser-only setup.
function ride(seed = 2718) {
  const world = generateWorld(seed);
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

// Steer with only the normal analog inputs. No teleports or bypassed colliders.
it.each(REGRESSION_SEEDS)('rides the opening route across Stonebow on seed %s', (seed) => {
  const r = ride(seed);
  const w: WorldSpec = r.world;
  const path = ['oak_to_bridge','bridge_to_mill'].flatMap(id=>w.roads.find(e=>e.id===id)!.points);
  const bike = r.bike;
  const distance = (p: {x:number,z:number}) => Math.hypot(bike.x-p.x,bike.z-p.z);
  let closest = 0, crossed = false;
  for (let frame=0; frame<60*65 && distance(path.at(-1)!)>1.4; frame++) {
    while (closest+1<path.length && distance(path[closest+1])<=distance(path[closest])) closest++;
    let target=closest;
    while (target+1<path.length && distance(path[target])<4.5) target++;
    const p=path[target];
    const delta=Math.atan2(p.x-bike.x,p.z-bike.z)-bike.yaw;
    const turn=Math.atan2(Math.sin(delta),Math.cos(delta));
    const right=Math.max(-1,Math.min(1,-turn*2.2));
    r.stepBicycle(1/60,{forward:bike.speed<5.5 ? 1 : 0, right});
    if (distance(w.bridges[0])<1.5 && bike.y>w.bridges[0].riverY+0.5) crossed=true;
  }
  expect(crossed).toBe(true);
  expect(distance(path.at(-1)!)).toBeLessThanOrEqual(1.4);
  expect(r.traveler.mode).toBe('bike');
});

it('lets a bike travel parallel to a close rail but stops a wheel turning into it', () => {
  const r = ride();
  const { x, z } = r.bike;
  r.obstacleFree = createClearanceIndex([
    { kind: 'box', x: x + 0.76, z, halfW: 0.09, halfD: 4, yaw: 0, label: 'rail' },
  ]);
  expect(r.bikeClear(x, z, 0)).toBe(true);
  expect(r.bikeClear(x, z, Math.PI / 2)).toBe(false);
  const end = r.resolveMove(x, z, x + 3, z + 2, 0.48, 0);
  expect(end.x).toBeLessThan(x + 0.2);
  expect(end.z).toBeCloseTo(z + 2);
});

it('can steer from each outer arrival to its seal on the painted route', { timeout: 20000 }, () => {
  const rider = ride();
  const journal = new Journey(rider.world, true);
  for (let id = 1; id <= 6; id++) {
    const bike = rider.bike;
    Object.assign(bike, journal.destination(id), { speed: 0, steerAngle: 0 });
    for (let frame = 0; frame < 60 * 35 && !journal.unlocked(id); frame++) {
      const radius = Math.hypot(bike.x, bike.z);
      const goal = roadPoint(id, Math.min(586, radius + 4.2));
      const delta = Math.atan2(goal.x - bike.x, goal.z - bike.z) - bike.yaw;
      const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
      const right = Math.max(-1, Math.min(1, -turn * 2.2));
      rider.stepBicycle(1 / 60, { forward: bike.speed < 6 ? 1 : 0, right });
      if (frame % 20 === 0) expect(roadDistance(bike.x, bike.z)).toBeLessThan(2.5);
      journal.update(rider.traveler, 1 / 60);
    }
    expect(journal.unlocked(id), 'district ' + id).toBe(true);
  }
});
