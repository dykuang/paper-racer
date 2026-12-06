import * as THREE from 'three';
import type { BuiltTrack,TrackProjection } from './TrackBuilder';
import type { VehicleState } from '../vehicle/Vehicle';
import { ribbonSupport } from './RoadSupport';
import type { Confetti } from './Confetti';
import { planShortcuts, projectShortcut, horizontalDistance, shortcutOnRoad, type ShortcutPlan, type BranchProjection } from './ShortcutRoutes';

const GATE=.32;
const TEAR_SPEED=5;
const GATE_RUNUP=5;
type Branch={plan:ShortcutPlan;open:boolean;opening:number;deck:THREE.Mesh;approach?:THREE.Mesh;fence:THREE.Group;pieces:THREE.Mesh[];tearAge:number;visualLevel:number;visualTear:number;pad:THREE.Mesh};
export type BranchMap={points:readonly {x:number;z:number}[];open:boolean;hidden:boolean};
const material=(color:number)=>new THREE.MeshStandardMaterial({color,roughness:.96,side:THREE.DoubleSide});
function ribbon(plan:ShortcutPlan,start:number,end:number,color:number):THREE.Mesh{
  const p:number[]=[],idx:number[]=[];
  for(let i=start;i<=end;i++){
    const s=plan.samples[i]!;
    for(const side of [-1,0,0,1])p.push(s.position.x+s.right.x*plan.width/2*side,s.position.y+.045,s.position.z+s.right.z*plan.width/2*side);
    if(i>start){const a=(i-start-1)*4;for(const lane of [0,2])idx.push(a+lane,a+lane+1,a+lane+4,a+lane+1,a+lane+5,a+lane+4);}
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(idx);g.computeVertexNormals();
  const mesh=new THREE.Mesh(g,material(color));mesh.name='shortcut-paper-deck';mesh.receiveShadow=true;
  return mesh;
}
export class ShortcutCourse{
  readonly root=new THREE.Group();
  private readonly branches:Branch[];
  private active?:Branch;
  private validProgress=0;
  private readonly scratch=new THREE.Vector3();
  constructor(readonly track:BuiltTrack){
    this.root.name='paper-shortcuts';
    this.branches=planShortcuts(track).map(plan=>{
      const end=plan.samples.length-1,gate=Math.round(GATE*end);
      const deck=ribbon(plan,plan.kind==='hidden'?gate:0,end,plan.kind==='bridge'?0xd1b98b:0xb7a17d);
      const approach=plan.kind==='hidden'?ribbon(plan,0,gate,0xc3b28f):undefined;
      deck.visible=plan.kind==='bridge';this.root.add(deck);if(approach)this.root.add(approach);
      const fence=new THREE.Group(),pieces:THREE.Mesh[]=[];
      const s=plan.samples[gate]!;
      fence.position.copy(s.position);fence.rotation.y=Math.atan2(-s.tangent.x,-s.tangent.z);
      if(plan.kind==='hidden'){
        for(let i=0;i<7;i++){
          const shape=new THREE.Shape(),w=plan.width/7;
          shape.moveTo(-w/2,0);shape.lineTo(w/2,0);shape.lineTo(w/2,1.6);shape.lineTo(w*.17,1.48);shape.lineTo(-w*.1,1.68);shape.lineTo(-w/2,1.52);shape.closePath();
          const m=new THREE.Mesh(new THREE.ShapeGeometry(shape),material(i%2?0xc88e59:0xe2c397));
          m.position.x=(i-3)*w;m.name='tearable-fence-panel';fence.add(m);pieces.push(m);
        }
        this.root.add(fence);
      }
      const trigger=track.samples[Math.max(0,Math.round((plan.start-.065)*(track.samples.length-1)))]!;
      const pad=new THREE.Mesh(new THREE.BoxGeometry(track.def.width*.82,.05,2.4),material(plan.kind==='bridge'?0x448f8d:0xb47a43));
      pad.position.copy(trigger.position);pad.position.y+=.07;
      pad.rotation.order='YXZ';pad.rotation.y=Math.atan2(-trigger.tangent.x,-trigger.tangent.z);pad.rotation.x=Math.asin(trigger.tangent.y);
      pad.name=plan.kind==='bridge'?'bridge-trigger-pad':'hidden-route-hint';this.root.add(pad);
      return {plan,open:false,opening:0,deck,approach,fence,pieces,tearAge:0,visualLevel:-1,visualTear:-1,pad};
    });
    this.syncVisuals();
  }
  get activeKind(){return this.active?.plan.kind;}
  get mapRoutes():BranchMap[]{return this.branches.map(b=>({points:b.plan.samples.map(s=>s.position),open:b.open,hidden:b.plan.kind==='hidden'}));}
  isOpen(kind:string):boolean{return this.branches.some(b=>b.plan.kind===kind&&b.open);}
  /** Main-road trigger pad; deployment stays open for the remainder of the race. */
  step(dt:number,alongT:number,onMain:boolean,speed:number):void{
    if(dt<=0)return;
    for(const b of this.branches){
      if(b.plan.kind==='bridge'&&!b.open){
        if(onMain&&speed>2&&alongT>=b.plan.start-.07&&alongT<=b.plan.start-.045)b.opening=Math.max(b.opening,.001);
        if(b.opening>0){b.opening=Math.min(1,b.opening+dt/1.05);b.open=b.opening===1;}
      }
      if(b.plan.kind==='hidden'&&b.open)b.tearAge=Math.min(1.2,b.tearAge+dt);
    }
  }
  /** Projection is pure. Only advance() may switch the chosen path. */
  project(point:THREE.Vector3,hint?:number):TrackProjection{
    return this.active?projectShortcut(this.track,this.active.plan,point):this.track.project(point,hint);
  }
  get halfWidth():number{return this.active?this.active.plan.width/2:this.track.def.width/2;}
  /** Only deployed deck/visible approach contributes a physical surface. */
  supportHeight(point:THREE.Vector3):number|undefined{
    let height:number|undefined;
    for(const b of this.branches){
      if(b.plan.kind==='bridge'&&!b.open)continue;
      const end=b.plan.kind==='hidden'&&!b.open?Math.round(GATE*(b.plan.samples.length-1)):b.plan.samples.length-1;
      const h=ribbonSupport(b.plan.samples,b.plan.width/2,point,0,end);
      if(h!==undefined)height=Math.max(height??-Infinity,h);
    }
    return height;
  }
  private atDistance(b:Branch,distance:number):BranchProjection{
    const samples=b.plan.samples,d=THREE.MathUtils.clamp(distance,0,b.plan.length);
    let i=0;while(i<samples.length-2&&samples[i+1]!.distance<d)i++;
    const a=samples[i]!,z=samples[i+1]!;
    const point=a.position.clone().lerp(z.position,THREE.MathUtils.clamp((d-a.distance)/(z.distance-a.distance),0,1));
    return projectShortcut(this.track,b.plan,point);
  }
  /** Entry is only possible from the forward approach; rejoining requires the physical endpoint.
   * Driving off the branch never grants a remote checkpoint or exit. */
  advance(previous:VehicleState,next:VehicleState,height:number,hint:number,confetti?:Confetti):{vehicle:VehicleState;projection:TrackProjection;onRoute:boolean;tear:number}{
    const point=this.scratch.set(next.x,0,next.z);
    let main=this.track.project(point,hint),tear=0;
    if(!this.active&&next.speed>0){
      const before=this.track.project(this.scratch.set(previous.x,0,previous.z),hint);
      point.set(next.x,0,next.z);
      for(const b of this.branches){
        if(b.plan.kind==='bridge'&&!b.open)continue;
        if(before.alongT<b.plan.start-.012||before.alongT>b.plan.start+.045)continue;
        if(horizontalDistance(this.scratch.set(previous.x,0,previous.z),before)>this.track.def.width/2+.5)continue;
        point.set(next.x,0,next.z);
        const q=projectShortcut(this.track,b.plan,point);
        const forward=-Math.sin(next.yaw)*q.tangent.x-Math.cos(next.yaw)*q.tangent.z;
        if(q.fraction>.27||forward<.45||!shortcutOnRoad(point,q)||Math.abs(height-q.position.y)>2.5)continue;
        if(horizontalDistance(point,q)+.25>=horizontalDistance(point,main))continue;
        this.active=b;this.validProgress=q.fraction;break;
      }
    }
    point.set(next.x,0,next.z);
    const b=this.active;
    if(!b)return {vehicle:next,projection:main,onRoute:horizontalDistance(point,main)<=this.track.def.width/2+.5,tear};
    let q=projectShortcut(this.track,b.plan,point);
    const prev=projectShortcut(this.track,b.plan,new THREE.Vector3(previous.x,0,previous.z));
    if(b.plan.kind==='hidden'&&!b.open&&q.fraction>=GATE-.015&&!(next.speed<0&&q.fraction<prev.fraction)){
      // A solid paper gate across the branch, not an invisible teleport.
      if(next.speed>=TEAR_SPEED&&shortcutOnRoad(point,q)&&Math.abs(height-q.position.y)<2&&
          prev.fraction<GATE+.01&&Math.abs(q.fraction-GATE)*b.plan.length<3.5&&Math.abs(q.fraction-this.validProgress)*b.plan.length<=6){
        b.open=true;b.tearAge=0;tear=next.speed;
        const gate=b.plan.samples[Math.round(GATE*(b.plan.samples.length-1))]!.position;
        confetti?.burst(gate.x,gate.z,Math.max(5,tear),[0xd7a16c,0xf5e4c6,0xb77a45],gate.y);
        next={...next,speed:next.speed*.88};
      }else{
        if(shortcutOnRoad(point,q)&&Math.abs(q.fraction-GATE)*b.plan.length<5&&Math.abs(prev.fraction-this.validProgress)*b.plan.length<=6){
          // Leave actual run-up space. Repeatedly stopping one simulation step
          // before the fence otherwise prevents reaching the tear threshold.
          q=this.atDistance(b,Math.min(this.validProgress*b.plan.length,(GATE-.015)*b.plan.length-GATE_RUNUP));
          this.validProgress=q.fraction;
          next={...previous,x:q.position.x,z:q.position.z,yaw:Math.atan2(-q.tangent.x,-q.tangent.z),speed:0,lateralSpeed:0,yawRate:0,steering:0};
          point.set(next.x,0,next.z);
        }else{next={...previous,speed:0,lateralSpeed:0};point.set(next.x,0,next.z);q=prev;}
      }
    }
    const routeValid=shortcutOnRoad(point,q)&&Math.abs(q.fraction-this.validProgress)*b.plan.length<=6;
    if(routeValid)this.validProgress=q.fraction;
    // Only return to main at the corresponding entry or exit, including reverse escape.
    const endpoint=q.fraction>.985?b.plan.end:q.fraction<.018?b.plan.start:undefined;
    if(endpoint!==undefined&&routeValid){
      const endHint=Math.round(endpoint*(this.track.samples.length-1));
      main=this.track.project(point,endHint);
      const forward=-Math.sin(next.yaw)*q.tangent.x-Math.cos(next.yaw)*q.tangent.z;
      if(horizontalDistance(point,main)<=this.track.def.width/2+.5&&Math.abs(main.alongT-endpoint)<.025&&
          ((q.fraction>.985&&forward*next.speed>0)||(q.fraction<.018&&forward*next.speed<0))){
        this.active=undefined;return {vehicle:next,projection:main,onRoute:true,tear};
      }
    }
    // Keep the last accepted progress when outside the branch corridor.
    if(!routeValid){
      const t=THREE.MathUtils.lerp(b.plan.start,b.plan.end,this.validProgress);
      const index=Math.round(t*(this.track.samples.length-1));
      q={...q,alongT:t,alongS:this.track.samples[index]!.distance,index};
    }
    return {vehicle:next,projection:q,onRoute:routeValid,tear};
  }
  resetProjection(back=0):BranchProjection|undefined{
    const b=this.active;if(!b)return undefined;
    let distance=this.validProgress*b.plan.length;
    if(b.plan.kind==='hidden'&&!b.open)distance=Math.min(distance,(GATE-.015)*b.plan.length-GATE_RUNUP);
    return this.atDistance(b,distance-back);
  }
  commitRecovery(alongT:number):void{
    const b=this.active;if(b)this.validProgress=THREE.MathUtils.clamp((alongT-b.plan.start)/(b.plan.end-b.plan.start),0,1);
  }
  syncVisuals(reduced=false):void{
    for(const b of this.branches){
      if(b.plan.kind==='bridge'){
        if(b.visualLevel===b.opening)continue;
        b.visualLevel=b.opening;
        const attr=b.deck.geometry.getAttribute('position'),angle=(1-b.opening)*Math.PI/2;
        for(let i=0;i<b.plan.samples.length;i++){
          const s=b.plan.samples[i]!;
          // Keep the junction ends flush instead of unfolding vertical panels across the main road.
          const endBlend=THREE.MathUtils.clamp(Math.min(s.distance,b.plan.length-s.distance)/8,0,1);
          const localAngle=angle*endBlend;
          for(let k=0;k<4;k++){
            const side=k===0?-1:k===3?1:0;
            const w=b.plan.width/2*Math.cos(localAngle)*side;
            attr.setXYZ(i*4+k,s.position.x+s.right.x*w,s.position.y+.045+Math.abs(side)*b.plan.width/2*Math.sin(localAngle),s.position.z+s.right.z*w);
          }
        }
        attr.needsUpdate=true;b.deck.geometry.computeVertexNormals();b.deck.geometry.computeBoundingSphere();
        b.deck.visible=b.opening>0;
      }else{
        b.deck.visible=b.open;
        const t=reduced&&b.open?1:Math.min(1,b.tearAge/1.2);
        if(b.visualTear===t)continue;
        b.visualTear=t;
        b.fence.visible=!b.open||t<1;
        b.pieces.forEach((m,i)=>{
          const side=i<3?-1:1;
          m.position.x=(i-3)*b.plan.width/7+side*t*(.6+i*.07);
          m.position.y=Math.sin(Math.PI*t)*1.4;
          m.position.z=-t*(1+i*.16);m.rotation.set(-t*1.35,side*t*1.5,side*t*.65);
          m.scale.setScalar(1-t*.65);
        });
      }
    }
  }
  message(t:number):string{
    if(this.active)return this.active.plan.kind==='bridge'?'纸桥捷径 · 沿路汇回主赛道':this.active.open?'隐藏路线 · 已发现':'纸围栏 · 加速撞破';
    const b=this.branches.find(b=>t>b.plan.start-.085&&t<b.plan.start+.025);
    return !b?'':b.plan.kind==='bridge'?(b.open?'纸桥已展开 · 留意分岔':b.opening>0?'纸桥正在展开':'前方青色踏板 · 展开纸桥'):(b.open?'隐藏路线已开启 · 留意分岔':'前方纸围栏 · 寻找隐藏路线');
  }
}
