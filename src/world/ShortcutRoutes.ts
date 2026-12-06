import * as THREE from 'three';
import type { BuiltTrack, TrackProjection, TrackSample } from './TrackBuilder';
import { mainRoadSupport } from './RoadSupport';

export type ShortcutKind='bridge'|'hidden';
export type ShortcutPlan={kind:ShortcutKind;start:number;end:number;width:number;samples:TrackSample[];length:number};
export const SHORTCUT_SPECS=[{kind:'bridge',start:.11,end:.27,width:9},{kind:'hidden',start:.56,end:.72,width:9}] as const;
const cache=new WeakMap<BuiltTrack,ShortcutPlan[]>();
/** Fixed, tangent-matched splines. Reference progress is immutable and distinct from physical length. */
export function planShortcuts(track:BuiltTrack):ShortcutPlan[]{
  if(track.def.id!=='fold-workshop')return [];
  const saved=cache.get(track);if(saved)return saved;
  const n=track.samples.length-1;
  const plans=SHORTCUT_SPECS.map(spec=>{
    const a=track.samples[Math.round(spec.start*n)]!,b=track.samples[Math.round(spec.end*n)]!;
    const chord=Math.hypot(a.position.x-b.position.x,a.position.z-b.position.z);
    const h=chord*.27;
    const ta=a.tangent.clone().multiplyScalar(h/Math.hypot(a.tangent.x,a.tangent.z));
    const tb=b.tangent.clone().multiplyScalar(h/Math.hypot(b.tangent.x,b.tangent.z));
    const curve=new THREE.CubicBezierCurve3(a.position.clone(),a.position.clone().add(ta),b.position.clone().sub(tb),b.position.clone());
    curve.arcLengthDivisions=500;curve.updateArcLengths();
    const samples:TrackSample[]=[];let length=0;
    const count=Math.max(32,Math.ceil(curve.getLength()/1.5));
    for(let i=0;i<=count;i++){
      const t=i/count,position=curve.getPointAt(t),tangent=curve.getTangentAt(t).normalize();
      const right=new THREE.Vector3(-tangent.z,0,tangent.x).normalize();
      // The branch must not be buried in the existing raised road shoulder.
      // Taper the clearance at the shared endpoints, retaining exact joins.
      const blend=THREE.MathUtils.clamp(Math.min(t,1-t)*16,0,1);
      const support=Math.max(...[-1,0,1].map(side=>mainRoadSupport(track,position.clone().addScaledVector(right,side*spec.width/2))));
      position.y+=blend*Math.max(0,support+.08-position.y);
      if(i)length+=position.distanceTo(samples[i-1]!.position);
      samples.push({position,tangent,right,distance:length});
    }
    for(let i=0;i<samples.length;i++)samples[i]!.tangent.copy(samples[Math.min(samples.length-1,i+1)]!.position).sub(samples[Math.max(0,i-1)]!.position).normalize();
    return {...spec,samples,length};
  });
  cache.set(track,plans);return plans;
}
export function nearShortcut(track:BuiltTrack,x:number,z:number,padding=0):boolean{
  return planShortcuts(track).some(p=>p.samples.some(s=>Math.hypot(x-s.position.x,z-s.position.z)<p.width/2+padding));
}
export type BranchProjection=TrackProjection & {fraction:number;routeHalfWidth:number};
export function projectShortcut(track:BuiltTrack,plan:ShortcutPlan,point:THREE.Vector3):BranchProjection{
  let best=Infinity,index=0,fraction=0;
  for(let i=0;i<plan.samples.length-1;i++){
    const a=plan.samples[i]!.position,b=plan.samples[i+1]!.position,dx=b.x-a.x,dz=b.z-a.z;
    const t=THREE.MathUtils.clamp(((point.x-a.x)*dx+(point.z-a.z)*dz)/(dx*dx+dz*dz),0,1);
    const d=(point.x-a.x-dx*t)**2+(point.z-a.z-dz*t)**2;
    if(d<best){best=d;index=i;fraction=t;}
  }
  const a=plan.samples[index]!,b=plan.samples[index+1]!;
  const position=a.position.clone().lerp(b.position,fraction);
  const tangent=a.tangent.clone().lerp(b.tangent,fraction).normalize(),right=a.right.clone().lerp(b.right,fraction).normalize();
  const u=THREE.MathUtils.lerp(a.distance,b.distance,fraction)/plan.length;
  const alongT=THREE.MathUtils.lerp(plan.start,plan.end,u);
  const mainIndex=alongT*(track.samples.length-1),i=Math.min(track.samples.length-2,Math.floor(mainIndex));
  const alongS=THREE.MathUtils.lerp(track.samples[i]!.distance,track.samples[i+1]!.distance,mainIndex-i);
  return {index:Math.round(mainIndex),alongT,alongS,position,tangent,right,
    lateralOffset:(point.x-position.x)*right.x+(point.z-position.z)*right.z,fraction:u,routeHalfWidth:plan.width/2};
}
export const horizontalDistance=(p:THREE.Vector3,q:TrackProjection)=>Math.hypot(p.x-q.position.x,p.z-q.position.z);
export function shortcutOnRoad(p:THREE.Vector3,q:BranchProjection):boolean{
  return horizontalDistance(p,q)<=q.routeHalfWidth+.5;
}
