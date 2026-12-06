import * as THREE from 'three';
import type { BuiltTrack, TrackSample } from './TrackBuilder';

/** Same two triangles as the road/bank/deck meshes, sampled in world XZ.
 * Do not extrapolate a ribbon beyond its physical end or create a phantom bank. */
function triangleHeight(x:number,z:number,ax:number,az:number,ay:number,bx:number,bz:number,by:number,cx:number,cz:number,cy:number):number|undefined{
  const ux=bx-ax,uz=bz-az,vx=cx-ax,vz=cz-az,px=x-ax,pz=z-az;
  const det=ux*vz-uz*vx;
  if(Math.abs(det)<1e-9)return undefined;
  const u=(px*vz-pz*vx)/det,v=(ux*pz-uz*px)/det;
  if(u< -1e-6||v< -1e-6||u+v>1+1e-6)return undefined;
  return ay+u*(by-ay)+v*(cy-ay);
}
function quadHeight(point:THREE.Vector3,a:TrackSample,b:TrackSample,left:number,right:number,outerLeft=false,outerRight=false):number|undefined{
  const ax=a.position.x+a.right.x*left,az=a.position.z+a.right.z*left;
  const bx=a.position.x+a.right.x*right,bz=a.position.z+a.right.z*right;
  const cx=b.position.x+b.right.x*left,cz=b.position.z+b.right.z*left;
  const dx=b.position.x+b.right.x*right,dz=b.position.z+b.right.z*right;
  const ay=outerLeft?-.02:a.position.y,by=outerRight?-.02:a.position.y;
  const cy=outerLeft?-.02:b.position.y,dy=outerRight?-.02:b.position.y;
  return triangleHeight(point.x,point.z,ax,az,ay,bx,bz,by,cx,cz,cy) ??
    triangleHeight(point.x,point.z,bx,bz,by,dx,dz,dy,cx,cz,cy);
}
export function ribbonSupport(samples:readonly TrackSample[],halfWidth:number,point:THREE.Vector3,first=0,last=samples.length-1,bank=false):number|undefined{
  let best:number|undefined;
  for(let i=Math.max(0,first);i<Math.min(last,samples.length-1);i++){
    const a=samples[i]!,b=samples[i+1]!,reach=halfWidth+(bank?12:0)+3;
    if(point.x<Math.min(a.position.x,b.position.x)-reach||point.x>Math.max(a.position.x,b.position.x)+reach||
       point.z<Math.min(a.position.z,b.position.z)-reach||point.z>Math.max(a.position.z,b.position.z)+reach)continue;
    const road=quadHeight(point,a,b,-halfWidth,halfWidth);
    if(road!==undefined)best=Math.max(best??-Infinity,road);
    if(bank){
      const left=quadHeight(point,a,b,-halfWidth-12,-halfWidth,true,false);
      const right=quadHeight(point,a,b,halfWidth,halfWidth+12,false,true);
      if(left!==undefined)best=Math.max(best??-Infinity,left);
      if(right!==undefined)best=Math.max(best??-Infinity,right);
    }
  }
  return best;
}
/** Main-road support is independent of scoring projection. A distant or crossing
 * physical strip can be found without moving the player's checkpoint cursor. */
export function mainRoadSupport(track:BuiltTrack,point:THREE.Vector3,hint?:number):number{
  const n=track.samples.length-1;
  let p=track.project(point,hint);
  if(hint!==undefined&&Math.hypot(point.x-p.position.x,point.z-p.position.z)>track.def.width/2+10)p=track.project(point);
  const width=track.def.width/2;
  let result=ribbonSupport(track.samples,width,point,p.index-4,p.index+5,true);
  if(track.def.closed&&p.index<5)result=Math.max(result??0,ribbonSupport(track.samples,width,point,n-5,n,true)??0);
  if(track.def.closed&&p.index>n-5)result=Math.max(result??0,ribbonSupport(track.samples,width,point,0,5,true)??0);
  return Math.max(0,result??0);
}

/** Wheel contact is evaluated after pitch/roll, so the front axle cannot cut
 * through the next raised paper facet while the vehicle centre is still behind it. */
export function wheelSupportLift(root:THREE.Object3D,wheels:readonly THREE.Mesh[],support:(point:THREE.Vector3)=>number,radius=.34):number{
  const p=new THREE.Vector3();let lift=0;
  for(const wheel of wheels){
    if(!wheel.parent)continue;
    p.copy(wheel.parent.position).applyQuaternion(root.quaternion).add(root.position);
    const ground=support(p);
    if(Number.isFinite(ground))lift=Math.max(lift,ground+.015-(p.y-radius));
  }
  return Math.max(0,lift);
}
