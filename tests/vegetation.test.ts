import { expect, it } from 'vitest';
import { plantAsset, plantSites } from '../src/assets/vegetation';
import { generateWorld } from '../src/world/generate';
import { SEASONS } from '../src/types';

it('resolves the four seasons to the complete packaged collection', () => {
  const files=import.meta.glob('/public/vegetation/*.glb',{query:'?url'});
  const kinds=['bamboo','cactus','tree','vines','bush_round','bush_small','bush_berry','bush_wide',
    'bush_tall','grass_medium','grass_tall','grass_blue','grass_short','grass_wide','flowers_white',
    'flowers_pink','reed_cattail','wheat'];
  const assets=new Set(SEASONS.flatMap(s=>kinds.map(k=>plantAsset(k,s))).filter(Boolean));
  expect(assets.size).toBe(34);
  for (const name of assets) expect(files).toHaveProperty(['/public/vegetation/'+name+'.glb']);
  expect(plantAsset('flowers_white','winter')).toBeNull();
  expect(plantAsset('grass_medium','winter')).toBeNull();
});

it('preserves orchard positions and places new plants off the roads', () => {
  const w=generateWorld(2718);
  const sites=plantSites(w,[],[]);
  const again=plantSites(w,[],[]);
  expect(sites).toHaveLength(again.length);
  sites.forEach((s,i)=>expect(s).toEqual({...again[i],y:expect.closeTo(again[i].y,4)}));
  expect(sites.filter(s=>s.kind==='tree').map(s=>[s.x,s.z]))
    .toEqual(w.trees.filter(t=>t.kind==='orchard').map(t=>[t.x,t.z]));
  for (const kind of ['tree','bamboo','cactus','vines']) expect(sites.some(s=>s.kind===kind),kind).toBe(true);
  for (const s of sites) {
    if (s.kind==='tree' || s.kind==='vines') continue;
    expect(w.roadInfoAt(s.x,s.z).factor).toBeLessThanOrEqual(0.05);
    expect(w.riverInfoAt(s.x,s.z).distToEdge).toBeGreaterThanOrEqual(1);
  }
});
