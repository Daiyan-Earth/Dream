import { it, expect } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { commute, onShift } from '../src/actors/commute';
import { createDefaultEnvironment } from '../src/environment/clock';
import { PaintedValleyEngine, buildCameraPresets } from '../src/game/engine';
import { generateWorld } from '../src/world/generate';
import { createClearanceIndex } from '../src/world/clearance';

it('finds a reversible commute around a fence and out of a blocked work address', () => {
  const free = (x:number,z:number) => !(x===2 && z<4) && (x!==0 || z!==0);
  const path = commute({x:0,z:0},{x:6,z:0},free);
  expect(path.at(-1)).toEqual({x:6,z:0});
  expect(path.some(p=>p.z>=4)).toBe(true);
  path.forEach(({x,z},i)=>{
    expect(free(x,z)).toBe(true);
    if(i) expect(Math.hypot(x-path[i-1].x,z-path[i-1].z)).toBe(1);
  });
  expect(commute({x:0,z:0},{x:4,z:1},()=>false)).toEqual([]);
});

it('keeps the angler on the jetty across seeds', () => {
  for (const seed of [0,2718,73021]) {
    const w = generateWorld(seed);
    const {x,z} = w.landmarks.reedwater;
    const free = createClearanceIndex(w.colliders);
    const path = commute({x:x+17.5,z:z+2},{x:x+32,z:z+2},(a,b)=>free(a,b)&&w.isWalkableWater(a,b));
    expect(path.length).toBeGreaterThan(12);
    expect(path.every(p=>Math.abs(p.z-z-2)<=1.45)).toBe(true);
  }
});

it('staggers shifts and brings outdoor workers back earlier in winter', () => {
  expect(onShift('Baker',5.3,'spring',0)).toBe(true);
  expect(onShift('Gardener',5.3,'spring',0)).toBe(false);
  expect(onShift('Gardener',18,'summer',0)).toBe(true);
  expect(onShift('Gardener',18,'winter',0)).toBe(false);
});

it('restores calendar and custom weather after switching between scenic views', () => {
  const r = Object.create(PaintedValleyEngine.prototype);
  const before = {...createDefaultEnvironment(), season:'spring', hour:12.5, day:2, weather:'shower'};
  Object.assign(r,{
    env:{...before}, traveler:{yaw:0}, presets:buildCameraPresets(generateWorld(2718)),
    camera:new PerspectiveCamera(), camCurTarget:new Vector3(), camCurPos:new Vector3(), camCurLook:new Vector3(),
    clearInputs(){}, emitHud(){}, saveNow(){}, updateUniformsFromLighting(){},
  });
  r.applyCameraPreset('RidgeNight');
  expect(r.env.auroraPreview).toBe(true);
  r.applyCameraPreset('MarketCorner');
  expect(r.env.season).toBe('summer');
  r.env.elapsed=12;
  r.applyCameraPreset(null);
  expect(r.env).toEqual({...before,elapsed:12});
  expect(r.activePreset).toBeNull();
});

it('releases the touch brake independently of the keyboard brake', () => {
  const r = Object.create(PaintedValleyEngine.prototype);
  Object.assign(r,{keys:new Set(),touchMove:{x:0,y:0},settings:{}});
  r.setTouchBrake(true);
  expect(r.readInput().brake).toBe(true);
  r.setTouchBrake(false);
  expect(r.readInput().brake).toBe(false);
  r.keys.add('Space');
  expect(r.readInput().brake).toBe(true);
});
