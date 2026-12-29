import { ring, seatRadius, routes } from './roads';
export const pathGLSL = /*glsl*/ `
 float realmPath(vec2 p){
   float r=length(p);
   float a=atan(p.x,-p.y);
   float k=floor(a*.95492966+.5);
   int i=int(mod(k+6.,6.));
   const vec2 bends[6]=vec2[6](${routes
     .slice(1)
     .map(([a, b]) => 'vec2(' + a + '.,' + b + '.)')
     .join(',')});
   float t=clamp((r-380.)/206.,0.,1.)*3.14159265;
   float shift=sin(t)*sin(t)*(bends[i].x+bends[i].y*sin(2.*t));
   float offset=r*sin(a-k*1.04719755-shift/max(1.,r));
   return min(abs(r-${ring}.),length(vec2(max(0.,r-${seatRadius}.),offset)));
 }
`;
