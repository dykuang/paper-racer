import { AUTO_GRAPH, planCampusTour, type TourLeg } from './CampusAutoRoute';
import { onTourRoad,canTourDrive } from './CampusDrive';
import {campusGroundHeight} from './CampusGround';
import { tourSpawn } from './CampusTourData';

export type TrafficKind='cycle'|'car';
type LaneLeg=TourLeg & {start:number;lane:number};
export type TrafficAgent={kind:TrafficKind;offset:number;speed:number;color:number};
const clamp=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v));
const mod=(v:number,n:number)=>(v%n+n)%n;
const taper=(length:number,u:number)=>Math.min(1,u/5,(length-u)/5);
// A continuous closed inspection route (return along the same network).
// Two-way traffic stays on its right, merging to the centre at junctions.
// Reuse actual tour graph, not race roads, so the deleted lake crossing is absent.
const spawn=tourSpawn(),forward=planCampusTour(spawn.x,spawn.z,AUTO_GRAPH).legs.filter(l=>l.length>1e-5);
const route=[...forward,...forward.slice().reverse().map(l=>({...l,a:l.b,b:l.a}))];
let total=0;
export const TRAFFIC_LEGS:LaneLeg[]=route.map(l=>{
  const ux=(l.b[0]-l.a[0])/l.length,uz=(l.b[1]-l.a[1])/l.length;
  const safe=(lane:number)=>Array.from({length:Math.ceil(l.length)+1},(_,i)=>{
    const u=i*l.length/Math.ceil(l.length),off=lane*taper(l.length,u);
    const x=l.a[0]+ux*u-uz*off,z=l.a[1]+uz*u+ux*off;
    return onTourRoad(x,z)&&canTourDrive(x,z);
  }).every(Boolean);
  const lane=[1.9,1.2,0].find(safe)??0;
  const q={...l,start:total,lane};total+=l.length;return q;
});
export const TRAFFIC_LENGTH=total;
function sample(distance:number){
  const d=mod(distance,TRAFFIC_LENGTH);
  let lo=0,hi=TRAFFIC_LEGS.length-1;
  while(lo<hi){const mid=(lo+hi+1)>>1;if(TRAFFIC_LEGS[mid]!.start<=d)lo=mid;else hi=mid-1;}
  const l=TRAFFIC_LEGS[lo]!,u=clamp(d-l.start,0,l.length),ux=(l.b[0]-l.a[0])/l.length,uz=(l.b[1]-l.a[1])/l.length;
  const off=l.lane*taper(l.length,u);
  return {x:l.a[0]+ux*u-uz*off,z:l.a[1]+uz*u+ux*off,ux,uz};
}
export function trafficPose(a:TrafficAgent,t:number){
  const d=a.offset+Math.max(0,t)*a.speed,p=sample(d),before=sample(d-1),after=sample(d+1);
  const dx=after.x-before.x,dz=after.z-before.z;
  return {x:p.x,y:.025+campusGroundHeight(p.x,p.z),z:p.z,yaw:Math.hypot(dx,dz)>.02?Math.atan2(-dx,-dz):Math.atan2(-p.ux,-p.uz),stride:Math.sin(t*8+a.offset),arm:0};
}
// Initially seed all roads (including short lanes); extras cover long legs.
// Cap total actors and share meshes. Offsets are arc lengths, never random
// world positions, so even remote routes receive moving traffic.
export const TRAFFIC_AGENTS:TrafficAgent[]=(()=>{
  const result:TrafficAgent[]=[],seen=new Set<number>();
  const add=(offset:number)=>{
    if(result.length>=104)return;
    const i=result.length,kind=i%3===0?'car':'cycle';
    result.push({kind,offset,speed:kind==='car'?5.2+(i%4)*.28:3.1+(i%3)*.32,color:i%4});
  };
  for(const l of TRAFFIC_LEGS.slice(0,forward.length)){
    if(l.road<0||seen.has(l.road))continue;
    seen.add(l.road);add(l.start+l.length*.5);
  }
  for(let d=40;d<TRAFFIC_LENGTH&&result.length<104;d+=Math.max(75,TRAFFIC_LENGTH/95)){
    if(result.some(a=>Math.min(Math.abs(a.offset-d),TRAFFIC_LENGTH-Math.abs(a.offset-d))<28))continue;
    add(d);
  }return result;
})();
