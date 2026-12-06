import * as THREE from 'three';
import type { BuiltTrack } from './TrackBuilder';
import { trackSurface } from './TrackBuilder';
import { nearShortcut } from './ShortcutRoutes';
import { inFoldZone } from './TrackData';
import type { Confetti } from './Confetti';
import { CAMPUS_TRACK_ID } from './CampusRoutes';

type Kind='tree'|'sign'|'plane'|'leaves'|'puddle';
type Prop={kind:Kind;x:number;y:number;z:number;yaw:number;index:number;energy:number;side:number;cooldown:number};
export type WakeCar={x:number;z:number;y:number;speed:number};
const LIMIT=18;
const KINDS:Kind[]=['tree','sign','plane','leaves','puddle'];
const palette:Record<Kind,number>={tree:0x58845e,sign:0xc97940,plane:0xf2e8d1,leaves:0xb7a453,puddle:0x83b8c5};
function geometry(kind:Kind):THREE.BufferGeometry {
  if(kind==='tree'){
    const shape=new THREE.Shape();shape.moveTo(-.10,0);shape.lineTo(-.10,.8);shape.lineTo(-1.1,.8);shape.lineTo(-.6,1.8);shape.lineTo(-.9,1.8);shape.lineTo(0,3.8);shape.lineTo(.9,1.8);shape.lineTo(.6,1.8);shape.lineTo(1.1,.8);shape.lineTo(.10,.8);shape.lineTo(.10,0);shape.closePath();
    return new THREE.ExtrudeGeometry(shape,{depth:.05,bevelEnabled:false});
  }
  if(kind==='sign'){const s=new THREE.Shape();s.moveTo(-.09,0);s.lineTo(.09,0);s.lineTo(.09,1.3);s.lineTo(.65,1.3);s.lineTo(.65,2.15);s.lineTo(-.65,2.15);s.lineTo(-.65,1.3);s.lineTo(-.09,1.3);s.closePath();return new THREE.ExtrudeGeometry(s,{depth:.07,bevelEnabled:false});}
  if(kind==='plane'){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([0,.18,-.95,-.95,0,.65,0,.30,.28,0,.18,-.95,0,.30,.28,.95,0,.65],3));g.computeVertexNormals();return g;}
  if(kind==='puddle'){const g=new THREE.CircleGeometry(1,10);g.rotateX(-Math.PI/2);g.scale(1,1,1.5);return g;}
  const g=new THREE.BufferGeometry();const a:number[]=[];for(let i=0;i<6;i++){const x=Math.sin(i*2.4)*.8,z=Math.cos(i*2.4)*.8;a.push(x,.05,z,x+.24,.05,z+.08,x+.05,.05,z+.28);}g.setAttribute('position',new THREE.Float32BufferAttribute(a,3));g.computeVertexNormals();return g;
}
/** Non-solid paper cutouts. One instanced batch per kind, no physics or random race penalties. */
export class PaperInteractions {
  readonly root=new THREE.Group();
  private readonly props:Prop[]=[];
  private readonly meshes=new Map<Kind,THREE.InstancedMesh>();
  private readonly pose=new THREE.Object3D();
  constructor(track:BuiltTrack,wet:boolean,seed:number){
    this.root.name='paper-world-interactions';
    if(track.def.kind!=='race'||track.def.id===CAMPUS_TRACK_ID)return;
    for(const kind of KINDS){
      if(kind==='puddle'&&!wet)continue;
      const mesh=new THREE.InstancedMesh(geometry(kind),new THREE.MeshStandardMaterial({color:palette[kind],side:THREE.DoubleSide,roughness:.95,flatShading:true}),LIMIT);
      mesh.name='paper-interaction-'+kind;mesh.count=0;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.meshes.set(kind,mesh);this.root.add(mesh);
    }
    const n=track.samples.length-1;
    for(let i=0;i<LIMIT*4;i++){
      const t=(i+.5)/(LIMIT*4);
      if(inFoldZone(track.def,t,.012))continue;
      const kind=KINDS[(i+(seed>>>0)%5)%5]!,mesh=this.meshes.get(kind);
      if(!mesh||mesh.count>=LIMIT)continue;
      const sample=track.samples[Math.round(t*n)]!, side=i%2?1:-1;
      const offset=side*(track.def.width/2+(kind==='puddle'?-2:kind==='leaves'?.6:kind==='plane'?1.5:2.6));
      const x=sample.position.x+sample.right.x*offset,z=sample.position.z+sample.right.z*offset;
      if(nearShortcut(track,x,z,1.2))continue;
      const projection=track.project(new THREE.Vector3(x,0,z));
      if(Math.abs(projection.alongT-t)>.025)continue;
      const y=trackSurface(projection,track.def.width/2,0,0).height;
      const prop={kind,x,y:y+.08,z,yaw:Math.atan2(-sample.tangent.x,-sample.tangent.z),index:mesh.count++,energy:0,side,cooldown:0};
      this.props.push(prop);this.write(prop,mesh);
    }
    for(const mesh of this.meshes.values()){mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.visible=mesh.count>0;}
  }
  get count():number{return this.props.length;}
  private write(p:Prop,mesh:THREE.InstancedMesh):void{
    const pose=this.pose,e=p.energy;
    pose.position.set(p.x,p.y,p.z);pose.rotation.set(0,p.yaw,0);pose.scale.set(1,1,1);
    if(p.kind==='tree')pose.rotation.z=p.side*e*.33;
    if(p.kind==='sign')pose.rotation.z=p.side*e*.52;
    if(p.kind==='plane'){pose.position.y+=.18+e*2.8;pose.position.x+=p.side*e*.8;pose.rotation.set(e*.35,p.yaw+e*1.6,p.side*e*.55);}
    if(p.kind==='leaves'){pose.position.y+=e*1.2;pose.rotation.y+=e*3;}
    if(p.kind==='puddle')pose.scale.set(1+e*.13,1,1+e*.13);
    pose.updateMatrix();mesh.setMatrixAt(p.index,pose.matrix);
  }
  update(dt:number,cars:readonly WakeCar[],confetti?:Confetti,reduced=false):void{
    if(dt<=0)return;
    const changed=new Set<THREE.InstancedMesh>();
    for(const p of this.props){
      p.cooldown=Math.max(0,p.cooldown-dt);
      let target=0;
      for(const car of cars){
        if(Math.abs(car.y-p.y)>3)continue;
        const distance=Math.hypot(car.x-p.x,car.z-p.z),range=p.kind==='puddle'?2.1:8;
        if(distance>=range||Math.abs(car.speed)<3)continue;
        target=Math.max(target,(1-distance/range)*Math.min(1,Math.abs(car.speed)/18));
        if((p.kind==='puddle'||p.kind==='leaves')&&p.cooldown===0&&target>.15){
          if(!reduced)confetti?.burst(p.x,p.z,4+target*5,[palette[p.kind],0xe8e4d4],p.y);
          p.cooldown=1.1;
        }
      }
      const next=reduced?0:p.energy+(target-p.energy)*(1-Math.exp(-(target>p.energy?8:2.2)*dt));
      if(Math.abs(next-p.energy)<.001)continue;
      p.energy=next;const mesh=this.meshes.get(p.kind)!;this.write(p,mesh);changed.add(mesh);
    }
    for(const mesh of changed)mesh.instanceMatrix.needsUpdate=true;
  }
}
