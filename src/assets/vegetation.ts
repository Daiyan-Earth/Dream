import { butterflies } from '../actors/butterflies';
import { bendGrass, meadowLight } from '../paint/meadowLight';
import * as THREE from 'three';
import { createStream } from '../world/rng';
import type { QualityPreset, Season, WorldSpec } from '../types';
import type { PaintUniforms } from '../paint/shaders';

interface Stroke { isCrop: boolean; cropSlot: number; isReed: boolean; tint: number }
interface Plant { kind: string; x: number; y: number; z: number; yaw: number; scale: number; range: number }
const cell = 24;
const key = (x: number, z: number) => x * 1024 + z;

export function plantAsset(kind: string, season: Season) {
  if (['tree','vines','bamboo','cactus'].includes(kind)) return kind + '_' + season;
  if (kind.startsWith('flowers') || kind === 'wheat') return season === 'winter' ? null : kind;
  if (kind.startsWith('grass')) {
    if (season === 'winter') return null;
    if (season === 'autumn') return kind === 'grass_short' ? 'grass_dry' : 'grass_autumn';
  }
  if (kind.startsWith('bush')) {
    if (season === 'winter') return 'bush_dry';
    if (season === 'autumn' && kind !== 'bush_berry') return 'bush_autumn';
  }
  return kind;
}

// Reuse the meadow's accepted locations. A separate stream keeps the world,
// collision layout and the positions of plants stable when the season changes.
export function plantSites(world: WorldSpec, records: Stroke[], matrices: number[]) {
  const rng = createStream(1,world.seed,'painted-plants');
  const sites: Plant[] = [];
  const add = (kind:string,x:number,y:number,z:number,scale:number,range:number,yaw=rng.range(0,6.283)) =>
    sites.push({kind,x,y,z,scale,range,yaw});
  const clear = (x:number,z:number,pad:number) =>
    !world.buildings.some(b => Math.hypot(x-b.x,z-b.z) < Math.hypot(b.width,b.depth)*0.5+pad)
    && Math.hypot(x-world.landmarks.mill_green.x,z-world.landmarks.mill_green.z)>12+pad;
  const grass = ['grass_medium','grass_short','grass_wide','grass_tall','grass_blue'];
  const bushes = ['bush_round','bush_wide','bush_small','bush_tall','bush_berry'];
  records.forEach((rec,i) => {
    const k=i*16, x=matrices[k+12], z=matrices[k+14];
    if (rec.isCrop && rec.cropSlot !== 0 || rec.tint > (rec.isReed ? 0.3 : rec.isCrop ? 0.13 : 0.38)) return;
    if (!clear(x,z,0.6)) return;
    const y = rec.isReed ? matrices[k+13] : world.terrainHeightAt(x,z)-0.04;
    if (rec.isReed) add('reed_cattail',x,y,z,rng.range(0.66,1.08),23);
    else if (rec.isCrop) add('wheat',x,y,z,rng.range(0.54,0.83),15);
    else {
      const patch = Math.sin(x*0.58+Math.cos(z*0.4))+Math.sin(z*0.6);
      if (patch>0.83 && rng.next()<0.36)
        add(Math.sin(x*0.17+z*0.22)>0 ? 'flowers_pink':'flowers_white',x,y,z,rng.range(0.39,0.65),20);
      else {
        const kind = patch < -1 ? 'grass_short' : rng.pick(grass);
        add(kind,x,y,z,rng.range(0.35,0.56),15);
      }
    }
  });
  for (const t of world.trees) {
    if (t.kind==='orchard') {
      add('tree',t.x,t.y-0.07,t.z,t.height/3.6,Infinity,t.yaw);
      continue;
    }
    if (t.kind==='spruce' || rng.next()>0.58) continue;
    for (let i=0;i<3;i++) {
      const a=rng.range(0,6.283), r=rng.range(1.4,3.8);
      const x=t.x+Math.sin(a)*r,z=t.z+Math.cos(a)*r;
      if (world.roadInfoAt(x,z).factor>0.05 || world.riverInfoAt(x,z).distToEdge<1 || !clear(x,z,1)) continue;
      const shrub = t.kind==='oak' ? rng.pick(['bush_tall','bush_berry','bush_wide'])
        : t.kind==='birch' ? rng.pick(['bush_small','bush_round']) : rng.pick(bushes);
      add(shrub,x,world.terrainHeightAt(x,z)-0.09,z,rng.range(0.68,1.18),35);
    }
    // These models hang from the origin. Anchor them under the lower canopy.
    if (t.kind==='oak' && rng.next()<0.4)
      add('vines',t.x,t.y+t.height*0.64,t.z,1.18,48,t.yaw);
  }
  const p=world.pond;
  for (const angle of [0.6,2.65,4.85]) {
    for (let i=0;i<13;i++) {
      const a=angle+rng.range(-0.21,0.21),r=rng.range(3,9);
      const x=p.x+Math.cos(a)*(p.radiusX+r), z=p.z+Math.sin(a)*(p.radiusZ+r);
      if (world.riverInfoAt(x,z).distToEdge>1 && world.roadInfoAt(x,z).factor<0.05 && clear(x,z,2))
        add('bamboo',x,world.terrainHeightAt(x,z)-0.12,z,rng.range(0.86,1.59),72);
    }
  }
  for (const rock of world.rocks) {
    if (rock.isRiver || rock.x<0 || rng.next()>0.23) continue;
    const x=rock.x+rock.scaleX+0.65,z=rock.z;
    if (world.riverInfoAt(x,z).distToEdge>22 && world.roadInfoAt(x,z).factor<0.01 && clear(x,z,2))
      add('cactus',x,world.terrainHeightAt(x,z)-0.08,z,rng.range(0.45,0.81),43);
  }
  return sites;
}

function painted(map: THREE.Texture, u: PaintUniforms, name: string, layers: THREE.Texture) {
  const grass = name.startsWith('grass_');
  return new THREE.ShaderMaterial({
    uniforms:{ ...u, layers:{value:layers}, flexible:{value:grass || name.startsWith('flowers_') || name==='wheat'}, paint:{value:map}, meadow:{value:grass} }, side:THREE.DoubleSide,
    vertexShader: /* glsl */ `
      ${bendGrass}
      ${meadowLight}
      uniform bool flexible;
      uniform vec3 uSunDir;
      uniform float uSunIntensity;
      uniform sampler2D layers;
      varying vec3 sunlight;
      attribute vec3 gustA, gustB;
      uniform float uTime,uWindStrength;
      uniform vec2 uWindDir;
      varying vec2 tex;
      varying vec3 point;
      varying float shade;
      void main(){
        vec2 root = instanceMatrix[3].xz;
        float phase = uTime*2.094 - dot(root,uWindDir)*0.61;
        vec3 sway = gustA*(0.5+0.5*sin(phase)) + gustB*sin(phase*2.0+0.4);
        point=(instanceMatrix*vec4(position+sway*uWindStrength,1.)).xyz;
        sunlight=fieldLight(point.xz,uTime,uSunIntensity);
        if (flexible) {
          // Quantized vertices have an offset origin. Estimate height from
          // normalized local Y and the uniform instance scale.
          float h=max(0.,position.y+0.57)*length(instanceMatrix[1].xyz);
          point+=partStems(point.xz,h);
          vec2 uvShade=root/768.+0.5+uSunDir.xz*(0.005/max(0.5,uSunDir.y));
          sunlight*=mix(vec3(1.),vec3(0.34,0.5,0.72),textureLod(layers,uvShade,0.).g);
        }
        tex=uv;
        shade=0.94+0.10*sin(root.x*2.4+root.y)+0.21*position.y;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 sunlight;
      uniform sampler2D paint;
      uniform bool meadow;
      uniform vec3 uGrassDark,uGrassLight;
      uniform vec3 uSunColor,uAmbientColor,uLanternPos,uFogColor;
      uniform float uSunIntensity,uLanternLevel,uFogDensity;
      varying vec2 tex;
      varying vec3 point;
      varying float shade;
      void main(){
        vec4 pigment=texture2D(paint,tex);
        // Opaque cutouts also work on non-MSAA software contexts. Partial
        // framebuffer alpha would let the page shine through leaf margins.
        if (pigment.a<0.45) discard;
        if (meadow) {
          float value=dot(pigment.rgb,vec3(0.24,0.66,0.10));
          pigment.rgb=mix(pigment.rgb,mix(uGrassDark,uGrassLight,0.18+0.74*value),0.65);
        }
        float pool=max(0.,1.-distance(point,uLanternPos)/8.5);
        vec3 light=uAmbientColor*0.44+uSunColor*(0.34+0.52*uSunIntensity)
                  +vec3(1.,0.63,0.26)*uLanternLevel*pool*pool;
        float air=distance(point,cameraPosition)*uFogDensity;
        gl_FragColor=vec4(mix(pigment.rgb*shade*light*sunlight,uFogColor,1.-exp(-pow(air,1.55))),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

export function buildVegetation(group: THREE.Group, world: WorldSpec, u: PaintUniforms,
  records: Stroke[], matrices: number[], layers: THREE.Texture, fallback: (visible:boolean)=>void) {
  const insects = butterflies(group,u);
  const loader = async () => {
    const [{GLTFLoader},{MeshoptDecoder}] = await Promise.all([
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/libs/meshopt_decoder.module.js')
    ]);
    return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  };
  let loading: ReturnType<typeof loader> | undefined;
  const cells = new Map<number,Plant[]>(), landmarks: Plant[] = [];
  for (const site of plantSites(world,records,matrices)) {
    if (site.range>24) { landmarks.push(site); continue; }
    const id=key(Math.floor(site.x/cell),Math.floor(site.z/cell));
    if (!cells.has(id)) cells.set(id,[]);
    cells.get(id)!.push(site);
  }
  type Batch = {mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    local: THREE.Matrix4; map: THREE.Texture};
  const batches=new Map<string,Batch>();
  const pending=new Set<string>();
  let season: Season, factor=1, disposed=false;
  const release = ({mesh,map}:Batch) => {
    group.remove(mesh);
    mesh.dispose(); mesh.geometry.dispose(); mesh.material.dispose(); map.dispose();
    if (typeof ImageBitmap !== 'undefined' && map.image instanceof ImageBitmap) map.image.close();
  };
  const active=new Map<string,string|null>();
  async function load(name:string) {
    pending.add(name);
    try {
      const reader=await (loading ??= loader());
      if (disposed) return;
      const gltf=await reader.loadAsync(import.meta.env.BASE_URL+'vegetation/'+name+'.glb');
      const plant=gltf.scene.children[0] as THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>;
      const geo=plant.geometry, map=plant.material.map!;
      plant.material.dispose();
      // Keep the quantization transform and both original wind displacements.
      const [a,b]=geo.morphAttributes.position!;
      geo.setAttribute('gustA',a);
      geo.setAttribute('gustB',b);
      geo.morphAttributes={};
      plant.updateMatrix();
      const mesh=new THREE.InstancedMesh(geo,painted(map,u,name,layers),name.startsWith('tree_') ? 32 : 256);
      const batch={mesh,map,local:plant.matrix};
      if (disposed || ![...active.values()].includes(name)) { release(batch); return; }
      mesh.name='vegetation/'+name;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled=false;
      mesh.count=0;
      batches.set(name,batch);
      group.add(mesh);
    } catch (error) {
      console.warn('Vegetation model unavailable',name,error);
    } finally { pending.delete(name); }
  }
  const frustum=new THREE.Frustum(), sphere=new THREE.Sphere();
  const matrix=new THREE.Matrix4(), dummy=new THREE.Object3D();
  const eye=new THREE.Vector3();
  let detailedOrchard=false;
  function submit(s:Plant) {
    if (s.kind==='tree' && !detailedOrchard) return;
    const name=active.get(s.kind);
    const batch=name && batches.get(name);
    if (!batch) return;
    const {mesh,local}=batch;
    if (mesh.count>=mesh.instanceMatrix.count) return;
    const range=s.range*factor;
    const d2=(eye.x-s.x)**2+(eye.z-s.z)**2;
    if (d2>=range*range) return;
    const hanging=s.kind==='vines', tree=s.kind==='tree';
    sphere.radius=s.scale*(tree || s.kind==='bamboo' ? 2.9 : 1.9);
    sphere.center.set(s.x,s.y+(hanging ? -1 : 1)*sphere.radius*0.6,s.z);
    if (!frustum.intersectsSphere(sphere)) return;
    if (s.kind.startsWith('flowers_')) insects.visit(s.x,s.y,s.z,eye);
    const scale=s.scale*(1-THREE.MathUtils.smoothstep(Math.sqrt(d2)/range,0.72,1));
    dummy.position.set(s.x,s.y,s.z);
    dummy.rotation.set(0,s.yaw,0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(mesh.count++,matrix.multiplyMatrices(dummy.matrix,local));
  }
  return {
    season(next:Season) {
      if (season===next || typeof document==='undefined') return;
      season=next;
      active.clear();
      const register=(s:Plant)=>{if (!active.has(s.kind)) active.set(s.kind,plantAsset(s.kind,next));};
      landmarks.forEach(register);
      for (const list of cells.values()) list.forEach(register);
      const wanted=new Set(active.values());
      for (const [name,batch] of batches) if (!wanted.has(name)) {
        release(batch); batches.delete(name);
      }
      for (const name of wanted) if (name && !pending.has(name) && !batches.has(name)) void load(name);
    },
    quality(q:QualityPreset) { factor=q==='low'?0.68:q==='balanced'?1:1.28; },
    update(camera:THREE.Camera) {
      eye.copy(camera.position);
      const orchard=world.landmarks.ribbon_fields;
      // Hysteresis avoids switching the whole orchard repeatedly on a turn.
      const near=batches.has('tree_'+season) && Math.hypot(eye.x-orchard.x,eye.z-orchard.z)
        < 42 + 35*factor + (detailedOrchard ? 9 : 0);
      if (near!==detailedOrchard) {
        detailedOrchard=near;
        fallback(!near);
      }
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      for (const {mesh} of batches.values()) mesh.count=0;
      insects.begin(season);
      landmarks.forEach(submit);
      const r=23*factor;
      for (let x=Math.floor((eye.x-r)/cell);x<=Math.floor((eye.x+r)/cell);x++)
        for (let z=Math.floor((eye.z-r)/cell);z<=Math.floor((eye.z+r)/cell);z++)
          cells.get(key(x,z))?.forEach(submit);
      insects.finish();
      for (const {mesh} of batches.values()) {
        mesh.visible=mesh.count>0;
        if (mesh.visible) mesh.instanceMatrix.needsUpdate=true;
      }
    },
    dispose() {
      disposed=true;
      insects.dispose();
      batches.forEach(release);
      batches.clear();
    }
  };
}
