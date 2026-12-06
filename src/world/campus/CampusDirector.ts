import * as THREE from 'three';
import {GUIDE_POINTS,STORY_CHAPTERS,type Chapter} from './CampusStory';
export type DirectorPose={position:THREE.Vector3;target:THREE.Vector3;focus:THREE.Vector3};
export type TourPose={x:number;z:number;yaw:number;speed:number};
export type ShotKind='gate'|'architecture'|'water'|'sports'|'landmark'|'travel';
export function shotKind(id:string,name:string):ShotKind{
  if(id.includes('gate'))return 'gate';
  if(/湖|池|草坪|海滩/.test(name))return 'water';
  if(/操场|体育|网球/.test(name))return 'sports';
  if(/楼|图书馆|中心/.test(name))return 'architecture';
  return 'landmark';
}
export function chapterForPose(x:number,z:number):Chapter|undefined{
  let best:Chapter|undefined,score=Infinity;
  for(const c of STORY_CHAPTERS){
    const d=Math.hypot(x-c.anchor[0],z-c.anchor[1]);
    if(d>c.radius)continue;
    // Prefer individual buildings over duplicate district summaries.
    const value=d+(c.point.id.startsWith('district-')?18:0)+Math.min(18,Math.hypot(x-c.point.x,z-c.point.z)*.08);
    if(value<score){score=value;best=c;}
  }
  return best;
}
export function directorPose(v:TourPose,aspect:number,chapter?:Chapter):DirectorPose{
  const zoom=Math.max(1,1/Math.max(.55,aspect)),p=chapter?.point;
  const type=p?shotKind(p.id,p.name):'travel';
  const target=new THREE.Vector3(v.x,1.5,v.z),focus=target.clone();
  let offset=52,azimuth=Math.PI/4;
  if(p&&chapter){
    const d=Math.hypot(v.x-chapter.anchor[0],v.z-chapter.anchor[1]),weight=.62*THREE.MathUtils.smoothstep(1-d/chapter.radius,0,1);
    const dx=p.x-v.x,dz=p.z-v.z,range=Math.hypot(dx,dz),cap=Math.min(1,56/Math.max(1,range));
    target.x+=dx*cap*weight;target.z+=dz*cap*weight;target.y+=Math.min(22,p.height*.45)*weight;
    focus.set(v.x+dx*cap*weight,target.y,v.z+dz*cap*weight);
    offset=type==='water'?70:type==='sports'?63:type==='gate'?43:52+Math.min(12,p.height*.18);
    // East/south camera is kept above roofs, with mild shot-specific azimuth.
    azimuth=type==='water'?.55:type==='architecture'?.98:type==='gate'?.68:Math.PI/4;
    offset=52+(offset-52)*Math.min(1,weight/.35);
    azimuth=Math.PI/4+(azimuth-Math.PI/4)*Math.min(1,weight/.35);
  }
  offset*=zoom;const position=target.clone().add(new THREE.Vector3(Math.sin(azimuth)*offset,offset,Math.cos(azimuth)*offset));
  position.y=Math.max(position.y,52,(p?.height??0)+22);
  return {position,target,focus};
}
export const DIRECTOR_POINTS=GUIDE_POINTS;
