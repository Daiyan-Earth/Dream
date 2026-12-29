import { ring, seatRadius } from './atlas';
export const pathGLSL = /*glsl*/ `
 float realmPath(vec2 p){
   float r=length(p);
   float a=atan(p.x,-p.y);
   float offset=r*sin(a-round(a*.95492966)*1.04719755);
   return min(abs(r-${ring}.),length(vec2(max(0.,r-${seatRadius}.),offset)));
 }
`;
