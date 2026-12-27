import { it, expect } from 'vitest';
import * as THREE from 'three';
import { buildMeadow } from '../src/assets/meadow';

it('culls distant meadows and restores every instance without rebuilding the world', () => {
  const root = new THREE.Group();
  const g = new THREE.PlaneGeometry();
  const mat = new THREE.MeshBasicMaterial();
  const data = Array.from({length:200},(_,i)=>
    new THREE.Matrix4().makeTranslation((i%100)*0.1 + (i>=100?320:0),0,0).toArray()).flat();
  const field = buildMeadow(root,g,mat,data);
  const tiles = root.children as THREE.InstancedMesh[];
  expect(tiles.length).toBe(2);
  field.update(new THREE.Vector3());
  expect(tiles.map(t=>t.visible)).toEqual([true,false]);
  field.quality('low');
  expect(tiles[0].count).toBe(43);
  field.update(new THREE.Vector3(320,0,0));
  field.quality('high');
  expect(tiles.map(t=>t.count)).toEqual([100,100]);
  expect(tiles.map(t=>t.visible)).toEqual([false,true]);
  field.dispose();
  expect(root.children).toHaveLength(0);
  g.dispose();
  mat.dispose();
});
