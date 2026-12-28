import * as THREE from 'three';
import type { Building } from '../types';

type Materials = Record<'timber'|'wood'|'glass'|'plaster'|'trim'|'iron'|'gold'|'red'|'green', THREE.Material>;

// Reuse a few primitives across all cottages. Static batching bakes these into
// the world once, leaving the animated sails and washing outside the batch.
export function villageKit(track: <T extends {dispose():void}>(v:T)=>T) {
  const block = track(new THREE.BoxGeometry());
  const round = track(new THREE.CylinderGeometry(0.5,0.5,1,12));
  const fruit = track(new THREE.IcosahedronGeometry(1,0));
  return (root:THREE.Group,b:Building,m:Materials) => {
    const put = (mat:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number,geo:THREE.BufferGeometry=block) => {
      const part = new THREE.Mesh(geo,mat);
      part.position.set(x,y,z);
      part.scale.set(w,h,d);
      root.add(part);
      return part;
    };
    if (b.kind === 'windmill') {
      put(m.timber,0,5.32,0,8.8,0.26,8.8,round);
      for(let i=0;i<16;i++) {
        const a = i*Math.PI/8;
        const x=4.16*Math.sin(a), z=4.16*Math.cos(a);
        put(m.timber,x,5.9,z,0.12,1.18,0.12);
        put(m.wood,x,6.44,z,1.7,0.12,0.15).rotation.y=a;
        if(i%2===0) put(m.timber,x*0.96,4.76,z*0.96,0.19,1.44,0.19).rotation.set(0.6,a,0,'YXZ');
      }
      put(m.timber,0,b.height-0.2,0,6.25,0.36,6.25,round);
      put(m.gold,0,b.height+b.roofHeight*0.94,0,0.33,0.5,0.33,fruit);
      return;
    }
    const w=b.width/2, d=b.depth/2, h=b.height+0.25;
    for (const side of [-1,1]) {
      // Recessed side windows and sills.
      put(m.timber,side*w,h-0.16,0,0.23,0.23,b.depth+0.42);
      for (const z of [-d*0.53,d*0.53]) {
        put(m.trim,side*w,2.44,z,0.25,1.74,1.25);
        put(m.glass,side*(w+0.14),2.44,z,0.08,1.4,0.96);
        put(m.timber,side*(w+0.19),2.44,z,0.05,1.52,0.08);
        put(m.timber,side*(w+0.19),2.49,z,0.05,0.08,1.04);
        put(m.wood,side*(w+0.14),1.57,z,0.48,0.15,1.52);
      }
      // Half-timbered inset beneath the slate eaves.
      const face = side*(d+0.76);
      const pitch = Math.atan2(b.roofHeight,w*1.2);
      put(m.timber,0,h,face,b.width*1.21,0.23,0.2);
      for(const slope of [-1,1]) {
        put(m.timber,slope*w*0.6,h+b.roofHeight/2,face,Math.hypot(w*1.2,b.roofHeight),0.2,0.17).rotation.z=-slope*pitch;
      }
      for(let i=-4;i<=4;i++) {
        const tall = b.roofHeight*(1-(Math.abs(i)+0.5)/5);
        put(m.plaster,i*w*0.225,h+tall/2,face,w*0.23,tall,0.07);
        if(i%2===0)put(m.wood,i*w*0.225,h+tall/2,face+side*0.06,0.13,tall,0.1);
      }
      const atticY = h+b.roofHeight*0.36;
      put(m.trim,0,atticY,face+side*0.12,1.25,0.16,1.25,round).rotation.x=Math.PI/2;
      put(m.glass,0,atticY,face+side*0.22,0.93,0.09,0.93,round).rotation.x=Math.PI/2;
      put(m.timber,0,atticY,face+side*0.28,0.98,0.085,0.06);
      put(m.timber,0,atticY,face+side*0.28,0.085,0.98,0.06);
      // Slate courses break up the long roof planes.
      for(let j=1;j<=5;j++){
        const f=j/6;
        put(m.trim,side*w*1.2*f,h+b.roofHeight*(1-f)+0.07,0,0.12,0.1,b.depth+1.4);
      }
    }
    // A shallow gabled dormer on the slope opposite the chimney.
    if (b.depth >= 5 && b.roofHeight >= 2.3) {
      const x = -w * 0.88;
      const y = h + b.roofHeight * (1 - 0.88 / 1.2);
      const z = d * (b.variant % 2 ? 0.24 : -0.24);
      put(m.plaster, x + 0.55, y + 0.49, z, 1.16, 1.12, 1.46);
      put(m.trim, x - 0.06, y + 0.52, z, 0.08, 1.02, 1.14);
      put(m.glass, x - 0.12, y + 0.54, z, 0.07, 0.81, 0.89);
      put(m.timber, x - 0.17, y + 0.54, z, 0.05, 0.88, 0.07);
      put(m.timber, x - 0.17, y + 0.54, z, 0.05, 0.07, 0.94);
      put(m.wood, x - 0.1, y + 0.09, z, 0.36, 0.12, 1.34);
      put(m.trim, x + 0.42, y + 1.03, z, 1, 0.98, 0.98).rotation.x = Math.PI / 4;
      for (const side of [-1, 1]) {
        put(m.timber, x + 0.58, y + 1.36, z + side * 0.46, 1.85, 0.15, 1.31).rotation.x = side * 0.75;
      }
    }

    // A plank door, wrought strap hinges, and brass latch.
    for (let i = -2; i <= 2; i++) {
      put(m.wood, i * 0.22, 1.53, d + 0.16, 0.20, 1.9, 0.046);
    }
    for (const y of [0.92, 2.16]) {
      put(m.iron, -0.35, y, d + 0.2, 0.48, 0.085, 0.055);
    }
    put(m.gold, 0.33, 1.43, d + 0.25, 0.089, 0.089, 0.089, fruit);

    // Split logs lie against the sheltered side, with pale cut ends.
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 4 - row; i++) {
        const z = 0.5 + (i - (3 - row) / 2) * 0.32;
        const y = 0.47 + row * 0.27;
        const x = -w - 0.53 - ((row + i) % 3) * 0.035;
        put(m.timber, x, y, z, 0.32, 0.88, 0.32, round).rotation.z = Math.PI / 2;
        put(m.wood, x - 0.45, y, z, 0.26, 0.03, 0.26, round).rotation.z = Math.PI / 2;
      }
    }
    if (b.hasStall) {
      // Hanging shop badges with a loaf or an apple, visible from the square.
      const sx = -w*0.84;
      put(m.iron,sx,3.97,d+0.72,0.12,0.13,1.66);
      for (const side of [-1,1]) put(m.iron,sx+side*0.25,3.72,d+1.37,0.06,0.52,0.06);
      put(m.timber,sx,3.12,d+1.37,1.25,0.17,1.25,round).rotation.x=Math.PI/2;
      put(m.trim,sx,3.12,d+1.46,1.05,0.07,1.05,round).rotation.x=Math.PI/2;
      if (b.kind==='bakery') {
        put(m.gold,sx,3.1,d+1.53,0.46,0.24,0.11,fruit);
        for (const k of [-1,0,1]) put(m.plaster,sx+k*0.16,3.16,d+1.63,0.05,0.17,0.02).rotation.z=-0.4;
      } else {
        for (const k of [-1,1]) put(m.red,sx+k*0.09,3.05,d+1.53,0.25,0.29,0.13,fruit);
        put(m.green,sx+0.1,3.4,d+1.54,0.18,0.084,0.07,fruit).rotation.z=0.55;
      }
      // Canvas valance, fruit trays and bakery loaves either side of the door.
      const width = b.width*0.72/11;
      for(let i=-5;i<=5;i++) {
        put(i%2 ? m.plaster : m.trim,i*width,2.56,d+2.2,width,0.28,0.12);
      }
      for(const side of [-1,1]) {
        const x = side*w*0.4;
        put(m.wood,x,0.55,d+1.47,1.37,1.04,0.84);
        for(let j=0;j<3;j++) put(m.timber,x,0.35+j*0.34,d+1.91,1.42,0.07,0.08);
        for(let j=0;j<12;j++) {
          const bread=b.kind==='bakery';
          const mat=bread ? m.gold : side>0 ? m.red : m.green;
          put(mat,x+(j%4-1.5)*0.29,1.14,d+1.46+(Math.floor(j/4)-1)*0.24,
            0.15,0.14,bread?0.21:0.14,fruit);
        }
      }
    } else {
      // Planted half barrels by cottage entrances.
      const x = b.variant%2 ? w-0.5 : 0.55-w;
      put(m.wood,x,0.41,d+0.77,0.85,0.86,0.85,round);
      put(m.iron,x,0.74,d+0.77,0.89,0.1,0.89,round);
      for(let i=0;i<7;i++) {
        const a=i*2.4;
        put(m.green,x+Math.cos(a)*0.26,0.88,d+0.77+0.26*Math.sin(a),0.32,0.35,0.31,fruit);
        put(i%2?m.gold:m.red,x+Math.cos(a)*0.35,1.14,d+0.77+0.35*Math.sin(a),0.15,0.17,0.14,fruit);
      }
    }
  };
}
