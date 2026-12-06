import * as THREE from 'three';
import { EAST_APPROACH, TOUR_BOUNDS } from './CampusTourData';
import { MAIN_LAKE, insidePatch } from './CampusEnvironmentData';

const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(t:number)=>{t=clamp(t);return t*t*(3-2*t);};
export const ARCH_WEST_X=(992-650)*1.35;
export const ARCH_EAST_X=(1057-650)*1.35;
export const ARCH_RISE=3.2;
export const LAKE_BASIN_DEPTH=2.7;
export function archCentreZ(x:number){
  for(let i=1;i<EAST_APPROACH.length;i++){
    const [a,b]=[EAST_APPROACH[i-1]!,EAST_APPROACH[i]!];
    if(x<=b[0]||i===EAST_APPROACH.length-1)return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);
  }
  return EAST_APPROACH[0]![1];
}
export function avenueRise(x:number,z:number){
  const t=(x-ARCH_WEST_X)/(ARCH_EAST_X-ARCH_WEST_X);
  if(t<=0||t>=1)return 0;
  const off=Math.abs(z-archCentreZ(x));
  return ARCH_RISE*Math.sin(Math.PI*t)**2*(1-smooth((off-8)/10));
}
function shorelineDistance(x:number,z:number){
  const p=MAIN_LAKE.outline!;let best=Infinity;
  for(let i=0;i<p.length;i++){
    const [a,b]=[p[i]!,p[(i+1)%p.length]!],dx=b[0]-a[0],dz=b[1]-a[1];
    const t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz));
    best=Math.min(best,Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t));
  }return best;
}
// Same local relief for printed page, low-poly ground, road ribbons and actors.
// Lake collision remains horizontal and independent of visual water level.
export function campusGroundHeight(x:number,z:number){
  if(Math.abs(x-MAIN_LAKE.x)<=MAIN_LAKE.rx&&Math.abs(z-MAIN_LAKE.z)<=MAIN_LAKE.rz&&insidePatch(MAIN_LAKE,x,z)){
    return -LAKE_BASIN_DEPTH*smooth(shorelineDistance(x,z)/5);
  }
  return avenueRise(x,z);
}
export function campusPitch(x:number,z:number,yaw:number){
  const dx=Math.sin(yaw),dz=Math.cos(yaw);
  return Math.atan2(campusGroundHeight(x-dx*1.4,z-dz*1.4)-campusGroundHeight(x+dx*1.4,z+dz*1.4),2.8);
}
export function reliefOverlaps(x0:number,z0:number,x1:number,z1:number){
  return (x1>=MAIN_LAKE.x-MAIN_LAKE.rx&&x0<=MAIN_LAKE.x+MAIN_LAKE.rx&&z1>=MAIN_LAKE.z-MAIN_LAKE.rz&&z0<=MAIN_LAKE.z+MAIN_LAKE.rz)||
    (x1>=ARCH_WEST_X&&x0<=ARCH_EAST_X&&z1>=archCentreZ(ARCH_WEST_X)-18&&z0<=archCentreZ(ARCH_EAST_X)+18);
}
// Adaptive tessellation: ordinary page cells remain two triangles. Only cells
// intersecting the local basin / arch receive finer 3 m triangles.
export function groundTileVertices(x0:number,z0:number,x1:number,z1:number):number[]{
  const local=reliefOverlaps(x0,z0,x1,z1),nx=local?Math.max(1,Math.ceil((x1-x0)/3)):1,nz=local?Math.max(1,Math.ceil((z1-z0)/3)):1;
  const out:number[]=[];
  const add=(x:number,z:number)=>out.push(x,campusGroundHeight(x,z),z);
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
    const a=x0+(x1-x0)*i/nx,b=x0+(x1-x0)*(i+1)/nx,c=z0+(z1-z0)*j/nz,d=z0+(z1-z0)*(j+1)/nz;
    add(a,c);add(a,d);add(b,c);add(b,c);add(a,d);add(b,d);
  }return out;
}
export function createReliefGround(material:THREE.Material){
  const b=TOUR_BOUNDS,positions:number[]=[],uv:number[]=[];
  for(let x=b.minX;x<b.maxX;x+=72)for(let z=b.minZ;z<b.maxZ;z+=72){
    const p=groundTileVertices(x,z,Math.min(x+72,b.maxX),Math.min(z+72,b.maxZ));
    for(let i=0;i<p.length;i+=3){positions.push(p[i]!,p[i+1]!-.025,p[i+2]!);uv.push(p[i]!/30,p[i+2]!/30);}
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.computeVertexNormals();
  const m=new THREE.Mesh(geo,material);m.name='campus-relief-ground';m.receiveShadow=true;return m;
}
