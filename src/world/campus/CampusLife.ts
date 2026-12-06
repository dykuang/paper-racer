import {campusGroundHeight,campusPitch} from './CampusGround';
import {CAMPUS_DETAIL} from './CampusQuality';
import type {ShadowQuality} from '../PaperLighting';
import {actorPrint} from './styles/PrintedArt';
import * as THREE from 'three';
import { createPaperMaterial } from '../PaperMaterial';
import { TOUR_ROADS, tourRoadDistance } from './CampusTourData';
import { canTourDrive } from './CampusDrive';
import { CAMPUS_BLOCKS, fieldElevation, type CampusBlock } from './CampusEnvironmentData';
import { TRAFFIC_AGENTS,trafficPose,type TrafficAgent } from './CampusTraffic';

export type LifeKind='walk'|'cycle'|'car'|'talk'|'phone'|'sit'|'run'|'football'|'basketball'|'tennis';
type P={x:number;z:number};
export type LifeActor={kind:LifeKind;origin:P;ux:number;uz:number;radius:number;phase:number;rate:number;color:number;field?:CampusBlock;side?:number;traffic?:TrafficAgent};
export type LifePose={x:number;y:number;z:number;yaw:number;stride:number;arm:number};
const TAU=Math.PI*2;
const dist=(a:P,b:P)=>Math.hypot(a.x-b.x,a.z-b.z);
const clearance=(x:number,z:number)=>tourRoadDistance(x,z)>=8.5&&canTourDrive(x,z);
function roadsidePose(a:LifeActor,t:number):LifePose{
  const q=t*a.rate+a.phase,c=Math.cos(q),s=Math.sin(q);
  if(a.kind==='talk'||a.kind==='phone'||a.kind==='sit')return {x:a.origin.x,y:campusGroundHeight(a.origin.x,a.origin.z),z:a.origin.z,yaw:a.phase,stride:0,arm:.12*Math.sin(t*2+a.phase)};
  const side=.85;
  const x=a.origin.x+a.ux*a.radius*c-a.uz*side*s,z=a.origin.z+a.uz*a.radius*c+a.ux*side*s;
  const dx=-a.ux*a.radius*s-a.uz*side*c,dz=-a.uz*a.radius*s+a.ux*side*c;
  return {x,y:campusGroundHeight(x,z),z,yaw:Math.atan2(-dx,-dz),stride:Math.sin(t*(a.kind==='cycle'?8:6.6)+a.phase),arm:Math.sin(t*6.6+a.phase)};
}
function fieldPoint(b:CampusBlock,x:number,z:number):P{
  return {x:b.x+x*Math.cos(b.yaw)+z*Math.sin(b.yaw),z:b.z-x*Math.sin(b.yaw)+z*Math.cos(b.yaw)};
}
function localActivity(a:LifeActor,t:number){
  const b=a.field!,q=t*a.rate+a.phase,s=Math.sin(q),c=Math.cos(q);
  if(a.kind==='run'){
    // Stadium track with semicircular ends; constant arc-length speed.
    const r=b.width*.40,h=Math.max(1,b.depth*.44-b.width*.46),len=4*h+TAU*r;
    let u=((q/TAU%1+1)%1)*len;
    if(u<2*h)return {x:r,z:-h+u};
    u-=2*h;if(u<Math.PI*r)return {x:r*Math.cos(u/r),z:h+r*Math.sin(u/r)};
    u-=Math.PI*r;if(u<2*h)return {x:-r,z:h-u};
    u-=2*h;return {x:-r*Math.cos(u/r),z:-h-r*Math.sin(u/r)};
  }
  if(a.kind==='football')return {x:b.width*(.12*s+.12*(a.side??1)),z:b.depth*.19*c};
  if(a.kind==='basketball')return {x:b.width*(.20*(a.side??1)+.08*s),z:b.depth*.24*c};
  return {x:b.width*(-.235+.12*s),z:b.depth*(-.235+(a.side??1)*.12+.025*c)};
}
export function lifePose(a:LifeActor,t:number):LifePose{
  if(a.traffic)return trafficPose(a.traffic,t);
  if(!a.field)return roadsidePose(a,t);
  const p=localActivity(a,t),n=localActivity(a,t+.02),w=fieldPoint(a.field,p.x,p.z),next=fieldPoint(a.field,n.x,n.z);
  return {x:w.x,y:fieldElevation(a.field)+.20,z:w.z,yaw:Math.atan2(w.x-next.x,w.z-next.z),stride:Math.sin(t*(a.kind==='run'?10:7)+a.phase),arm:Math.sin(t*5+a.phase)};
}
// One short checked oval per selected verge. No agents are added to physics,
// collision, or the road graph. Curves are checked along their full perimeter.
export function createLifeActors():LifeActor[]{
  const actors:LifeActor[]=[],origins:P[]=[];
  TOUR_ROADS.forEach((road,i)=>{
    const segments=road.slice(1).map((b,j)=>({a:road[j]!,b,length:Math.hypot(b[0]-road[j]![0],b[1]-road[j]![1])})).sort((a,b)=>b.length-a.length);
    for(const seg of segments){
      if(seg.length<22)continue;
      const ux=(seg.b[0]-seg.a[0])/seg.length,uz=(seg.b[1]-seg.a[1])/seg.length;
      let placed=false;
      for(const side of [1,-1])for(const offset of [10.5,12.5,15]){
        if(placed)continue;
        const origin={x:(seg.a[0]+seg.b[0])/2-uz*offset*side,z:(seg.a[1]+seg.b[1])/2+ux*offset*side};
        if(origins.some(p=>dist(p,origin)<17))continue;
        const radius=Math.min(17,seg.length*.27),kind:LifeKind='walk';
        const actor:LifeActor={kind,origin,ux,uz,radius,phase:i*.79,rate:1.45/radius,color:i%4};
        if(!Array.from({length:257},(_,k)=>roadsidePose({...actor,phase:0,rate:1},k*TAU/256)).every(p=>clearance(p.x,p.z)))continue;
        actors.push(actor);origins.push(origin);placed=true;
        // Companion, conversation, phone and seated vignettes in nearby verges.
        if(i%3===0&&actors.length<90){
          const q={x:origin.x-uz*3*side,z:origin.z+ux*3*side};
          if(clearance(q.x,q.z)){
            const mode:LifeKind=i%9===0?'talk':i%9===3?'phone':'sit';
            actors.push({...actor,kind:mode,origin:q,phase:i*.5,color:(i+1)%4});
            const companion={x:q.x+ux*1.2,z:q.z+uz*1.2};
            if(mode==='talk'&&clearance(companion.x,companion.z))actors.push({...actor,kind:'talk',origin:companion,phase:i*.5+Math.PI,color:(i+2)%4});
          }
        }
      }
      if(placed)break;
    }
  });
  for(const traffic of TRAFFIC_AGENTS){
    const pose=trafficPose(traffic,0);
    actors.push({kind:traffic.kind,origin:{x:pose.x,z:pose.z},ux:0,uz:0,radius:0,phase:0,rate:traffic.speed,color:traffic.color,traffic});
  }
  for(const b of CAMPUS_BLOCKS){
    const add=(kind:LifeKind,n:number,rate:number)=>{
      for(let i=0;i<n;i++)actors.push({kind,origin:{x:b.x,z:b.z},ux:1,uz:0,radius:0,phase:i*TAU/n,rate,color:i%4,field:b,side:i%2?1:-1});
    };
    if(b.kind==='sports'){add('run',6,.055);add('football',8,.48);}
    if(b.kind==='football')add('football',8,.48);
    if(b.kind==='court')add('basketball',4,.8);
    if(b.kind==='tennis')add('tennis',2,1.2);
  }
  return actors;
}
export const LIFE_ACTORS=createLifeActors();

function cutShape(points:number[][]){
  const s=new THREE.Shape();points.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();
  return new THREE.ExtrudeGeometry(s,{depth:.065,bevelEnabled:false});
}
type Batch={mesh:THREE.InstancedMesh;count:number};
// Shared instanced cut-card parts. Each visible person uses rigid hinged
// limbs; only the nearby compacted instances are submitted to WebGL.
export class CampusLife{
  readonly group=new THREE.Group();
  private batches:Record<string,Batch>={};
  private dummy=new THREE.Object3D();
  private root=new THREE.Matrix4();
  private time=0;private pending=1;
  private visible=true;
  private balls=CAMPUS_BLOCKS.filter(b=>['sports','court','tennis','football'].includes(b.kind));
  constructor(private readonly reducedMotion=false,storybook=false){
    this.group.name='campus-life-visual-only';
    const edge=createPaperMaterial('cutEdge',0xab9b82);
    const mat=(c:number)=>createPaperMaterial('cardstock',c,{roughness:1});
    const clothes=[0x557a91,0xb86a52,0xd5ae62,0x6f9568].map(mat);
    const skin=mat(0xd5ad89),hair=mat(0x4e4540),ink=mat(0x4f5b61),cream=mat(0xe6ddcb),metal=mat(0xa7a99d);
    const torso=cutShape([[-.23,0],[.23,0],[.31,.48],[.16,.64],[-.16,.64],[-.31,.48]]);
    const limb=cutShape([[-.07,0],[.07,0],[.06,-.48],[-.06,-.48]]);
    const head=cutShape(Array.from({length:10},(_,i)=>[Math.cos(i*TAU/10)*.16,Math.sin(i*TAU/10)*.19]));
    const unit=new THREE.BoxGeometry(1,1,1),wheel=new THREE.TorusGeometry(.34,.035,5,16);
    const cap=LIFE_ACTORS.length*5+40;
    const add=(key:string,g:THREE.BufferGeometry,m:THREE.Material|THREE.Material[])=>{
      const mesh=new THREE.InstancedMesh(g,m,cap);mesh.count=0;mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.name='life-'+key;this.group.add(mesh);this.batches[key]={mesh,count:0};
    };
    const printed=(color:number,map:THREE.Texture)=>new THREE.MeshStandardMaterial({color,map,roughness:1,metalness:0});
    const normalizeUV=(g:THREE.BufferGeometry)=>{
      g.computeBoundingBox();const b=g.boundingBox!,p=g.getAttribute('position'),uv=g.getAttribute('uv');
      for(let i=0;i<uv.count;i++)uv.setXY(i,(p.getX(i)-b.min.x)/Math.max(.001,b.max.x-b.min.x),(p.getY(i)-b.min.y)/Math.max(.001,b.max.y-b.min.y));
      uv.needsUpdate=true;
    };
    let shirts:THREE.Material[]=clothes,carPaint:THREE.Material[]=clothes,face:THREE.Material=skin;
    if(storybook){
      normalizeUV(torso);normalizeUV(head);
      const palette=[0x6d96b0,0xc86c56,0xd5ae62,0x7ca96f],shirt=actorPrint('shirt'),vehicle=actorPrint('vehicle');
      shirts=palette.map(c=>printed(c,shirt));carPaint=palette.map(c=>printed(c,vehicle));face=printed(0xe1b48b,actorPrint('face'));
      // The original unused skin/clothes materials still have other shared references
      // only for limbs (skin); dispose the unused per-instance clothes here.
      for(const material of clothes)material.dispose();
    }
    shirts.forEach((m,i)=>add('shirt'+i,torso,[m,edge]));
    add('head',head,[face,edge]);add('hair',unit,hair);add('leg',limb,[ink,edge]);add('arm',limb,[skin,edge]);
    add('bag',unit,cream);add('bike',unit,metal);add('wheel',wheel,ink);add('seat',unit,cream);
    add('ball',new THREE.IcosahedronGeometry(.17,0),mat(0xcf9551));
    add('whiteball',new THREE.IcosahedronGeometry(.20,0),cream);
    // Low-poly folded paper campus cars, compact instanced panels.
    carPaint.forEach((m,i)=>add('car-body'+i,unit,m));
    add('car-glass',unit,mat(0x86a8ac));add('car-trim',unit,cream);
    add('car-wheel',new THREE.CylinderGeometry(.29,.29,.20,10),storybook?printed(0xffffff,actorPrint('wheel')):ink);
    add('car-tail',unit,mat(0xb74b43));
  }
  invalidate(){this.pending=1;}
  setVisible(value:boolean){this.visible=value;this.group.visible=value;this.pending=1;}
  advance(dt:number){this.pending+=Math.max(0,dt);if(!this.reducedMotion)this.time+=Math.max(0,dt);}
  private part(key:string,x:number,y:number,z:number,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0){
    const b=this.batches[key]!;if(b.count>=b.mesh.instanceMatrix.count)return;
    const d=this.dummy;d.position.set(x,y,z);d.scale.set(sx,sy,sz);d.rotation.set(rx,ry,rz);d.updateMatrix();
    d.matrix.premultiply(this.root);b.mesh.setMatrixAt(b.count++,d.matrix);
  }
  private person(a:LifeActor,p:LifePose){
    const d=this.dummy;d.position.set(p.x,p.y,p.z);d.rotation.set(a.traffic?campusPitch(p.x,p.z,p.yaw):0,p.yaw,0,'YXZ');d.scale.setScalar(1);d.updateMatrix();this.root.copy(d.matrix);
    const bike=a.kind==='cycle',sit=a.kind==='sit',base=bike?.24:sit?-.34:0;
    const stride=this.reducedMotion?0:p.stride;
    this.part('shirt'+a.color,0,.82+base,0,1,1,1,bike?.24:0);
    this.part('head',0,1.62+base,0);
    this.part('hair',0,1.77+base,.035,.25,.10,.20);
    this.part('bag',0,1.12+base,.12,.34,.35,.18);
    for(const s of [-1,1]){
      this.part('leg',s*.115,.83+base,0,1,1.48,1,sit?-.9:s*stride*(bike?.42:.48));
      const arm=a.kind==='phone'&&s===1?-1.8:bike?-1.25:a.kind==='talk'?-.30+p.arm*.2:-s*stride*.32;
      this.part('arm',s*.28,1.36+base,0,1,1,1,arm,0,s*.14);
    }
    if(bike){
      for(const s of [-1,1])this.part('wheel',0,.34,s*.54,1,1,1,0,Math.PI/2);
      this.part('bike',0,.46,0,.07,.08,1.08);this.part('bike',0,.69,0,.07,.06,.68);
      this.part('bike',0,.60,-.36,.06,.57,.06,-.34);this.part('bike',0,.94,-.52,.46,.045,.045);
      this.part('seat',0,.80,.20,.19,.06,.27);
    }
    if(sit)this.part('seat',0,.38,.12,1.05,.10,.55);
    if(a.kind==='phone')this.part('bike',.28,1.44,-.26,.09,.16,.035);
  }
  private car(a:LifeActor,p:LifePose){
    const d=this.dummy;d.position.set(p.x,p.y,p.z);d.rotation.set(a.traffic?campusPitch(p.x,p.z,p.yaw):0,p.yaw,0,'YXZ');d.scale.setScalar(1);d.updateMatrix();this.root.copy(d.matrix);
    this.part('car-body'+a.color,0,.49,0,1.66,.55,3.28);
    this.part('car-body'+a.color,0,.86,.13,1.46,.39,1.70);
    this.part('car-glass',0,1.07,.12,1.34,.30,1.48);
    this.part('car-body'+a.color,0,1.26,.12,1.42,.12,1.30);
    this.part('car-glass',0,.99,-.76,1.29,.37,.07,-.35);
    for(const s of [-1,1]){
      for(const z of [-1.04,1.02])this.part('car-wheel',s*.83,.30,z,1,1,1,0,0,Math.PI/2);
      this.part('car-trim',s*.58,.51,-1.655,.35,.16,.06);
      this.part('car-tail',s*.59,.53,1.655,.29,.15,.06);
    }
    this.part('car-trim',0,.29,-1.66,1.49,.09,.10);
    this.part('car-trim',0,.29,1.66,1.49,.09,.10);
  }
  renderNear(camera:THREE.Vector3,driving:boolean,revealed?:(x:number,z:number)=>boolean,quality:ShadowQuality='high'){
    const preset=CAMPUS_DETAIL[quality];
    if(!this.visible||this.pending<1/preset.lifeHz)return;
    this.pending=0;
    for(const b of Object.values(this.batches))b.count=0;
    const radius=driving?preset.lifeRadius:preset.lifeRadius+35;
    for(const a of LIFE_ACTORS){
      if(camera.y>360)continue;
      // Traffic traverses the entire atlas. Cull by current pose, never its spawn.
      if(!a.traffic&&Math.hypot(camera.x-a.origin.x,camera.z-a.origin.z)>radius)continue;
      const pose=lifePose(a,this.time);
      if(Math.hypot(camera.x-pose.x,camera.z-pose.z)>radius||revealed&&!revealed(pose.x,pose.z))continue;
      if(a.kind==='car')this.car(a,pose);else this.person(a,pose);
    }
    for(const b of this.balls){
      if(Math.hypot(camera.x-b.x,camera.z-b.z)>radius||camera.y>360)continue;
      const t=this.time,tennis=b.kind==='tennis',football=b.kind==='sports'||b.kind==='football',q=t*(tennis?2.6:football?1.3:2);
      const x=football?b.width*.17*Math.sin(q):tennis?-b.width*.235+b.width*.09*Math.sin(q):b.width*.30*Math.sin(q);
      const z=tennis?b.depth*(-.235+.13*Math.cos(q)):b.depth*.12*Math.cos(q);
      const p=fieldPoint(b,x,z),d=this.dummy;if(revealed&&(!revealed(p.x,p.z)||b.kind==='sports'&&!revealed(b.x,b.z)))continue;
      d.position.set(p.x,fieldElevation(b)+.32+(this.reducedMotion?0:Math.abs(Math.sin(q))*(football?.5:tennis?1.5:2.4)),p.z);d.rotation.set(0,0,0);d.scale.setScalar(1);d.updateMatrix();this.root.copy(d.matrix);
      this.part(football?'whiteball':'ball',0,0,0);
    }
    for(const b of Object.values(this.batches)){b.mesh.count=b.count;b.mesh.instanceMatrix.needsUpdate=true;}
  }
}
