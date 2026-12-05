import * as THREE from 'three';
import type { BuiltTrack } from './TrackBuilder';
import { trackSurface } from './TrackBuilder';
import type { VehicleState, ControlState } from '../vehicle/Vehicle';

export const SMOKE_LIMIT = 72;
export const MARK_LIMIT = 240;
export const MARK_LIFE = 18;
export const MARK_STEP = 0.65;

export function speedFeedback(speed: number, topSpeed: number, acceleration: number, reduced: boolean): number {
  if (reduced || speed <= 0) return 0;
  const start = Math.min(18,topSpeed*0.28);
  const end = Math.max(start+1,Math.min(39,topSpeed*0.78));
  if(speed<=start)return 0;
  return THREE.MathUtils.clamp((speed-start)/(end-start)*0.92+Math.max(0,acceleration)*0.015,0,1);
}
export function slipStrength(vehicle: VehicleState, input: ControlState, grounded: boolean): number {
  if (!grounded || Math.abs(vehicle.speed) < 2) return 0;
  return THREE.MathUtils.clamp(Math.max((Math.abs(vehicle.lateralSpeed)-0.6)/3,
    input.handbrake ? Math.abs(vehicle.speed)/12 : 0,
    input.brake > 0.25 ? input.brake * THREE.MathUtils.clamp((Math.abs(vehicle.speed)-2)/8,0,1) : 0),0,1);
}
export function shakeStrength(impact: number): number {
  return THREE.MathUtils.clamp((impact-2)/18,0,1);
}

/** Bounded world-space paper puffs and terrain-conforming charcoal strokes. */
export class PaperMotion {
  readonly root = new THREE.Group();
  private readonly smoke: THREE.InstancedMesh;
  private readonly marks: THREE.Mesh;
  private readonly transform = new THREE.Object3D();
  private readonly point = new THREE.Vector3();
  private readonly puffs = Array.from({length:SMOKE_LIMIT},()=>({x:0,y:0,z:0,age:2,vx:0,vz:0,phase:0,strength:0}));
  private readonly ages = new Float32Array(MARK_LIMIT).fill(MARK_LIFE);
  private readonly vertices = new Float32Array(MARK_LIMIT*18);
  private readonly colors = new Float32Array(MARK_LIMIT*24);
  private readonly previous: [THREE.Vector3,THREE.Vector3] = [new THREE.Vector3(),new THREE.Vector3()];
  private cursor=0;
  private markCursor=0;
  private emission=0;
  private connected=false;
  private trailConnected=false;
  private readonly trailPoint = new THREE.Vector3();
  private readonly trailStart = new THREE.Vector3();
  private readonly trailEnd = new THREE.Vector3();
  private activeMarks=0;
  get visibleMarkCount():number { return this.activeMarks; }
  private smokeCap=SMOKE_LIMIT;
  private exhaustEmission=0;
  private markCap=MARK_LIMIT;

  constructor(private readonly wet=false) {
    const geometry = new THREE.BufferGeometry();
    // Folded cloud silhouette: three overlapping triangular facets.
    geometry.setAttribute('position',new THREE.Float32BufferAttribute([
      -0.7,0,0,-0.45,0.65,0,0.25,0.83,0,
      -0.7,0,0,0.25,0.83,0,0.75,0.26,0,
      -0.7,0,0,0.75,0.26,0,0.25,-0.28,0,
    ],3));
    const original = Array.from(geometry.getAttribute('position').array);
    const folded = [...original];
    for (let i=0;i<original.length;i+=3) folded.push(original[i+2]!, original[i+1]!, -original[i]!);
    for (let i=0;i<original.length;i+=3) folded.push(original[i]!, original[i+2]!, original[i+1]!);
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(folded,3));
    this.smoke=new THREE.InstancedMesh(geometry,new THREE.MeshBasicMaterial({
      color:wet?0xa7ccd2:0xf2e9d8,side:THREE.DoubleSide,transparent:true,opacity:0.76,depthWrite:false,
    }),SMOKE_LIMIT);
    this.smoke.frustumCulled=false;
    this.smoke.count=0;
    const strokes=new THREE.BufferGeometry();
    strokes.setAttribute('position',new THREE.BufferAttribute(this.vertices,3).setUsage(THREE.DynamicDrawUsage));
    strokes.setAttribute('color',new THREE.BufferAttribute(this.colors,4).setUsage(THREE.DynamicDrawUsage));
    this.marks=new THREE.Mesh(strokes,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
      side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-4,toneMapped:false}));
    this.marks.name='paper-skid-marks';
    this.marks.renderOrder=2;
    this.marks.frustumCulled=false;
    this.marks.visible=false;
    this.root.add(this.smoke,this.marks);
  }
  setQuality(quality:'low'|'medium'|'high'):void {
    this.smokeCap={low:16,medium:40,high:72}[quality];
    this.markCap={low:80,medium:160,high:240}[quality];
    for(let i=this.smokeCap;i<SMOKE_LIMIT;i++) this.puffs[i]!.age=2;
    for(let i=this.markCap;i<MARK_LIMIT;i++) this.ages[i]=MARK_LIFE;
    this.cursor%=this.smokeCap; this.markCursor%=this.markCap;
    this.marks.geometry.setDrawRange(0,this.markCap*6);
  }
  breakTrail():void { this.connected=false; this.trailConnected=false; this.emission=0; }
  private height(track:BuiltTrack,x:number,z:number,hint:number):number {
    return trackSurface(track.project(this.point.set(x,0,z),hint),track.def.width/2,0,0).height+0.085;
  }
  private mark(track:BuiltTrack,a:THREE.Vector3,b:THREE.Vector3,hint:number):void {
    const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
    if(len<0.08 || len>MARK_STEP*2) return;
    const w=0.21,ox=-dz/len*w,oz=dx/len*w;
    const idx=this.markCursor;this.markCursor=(idx+1)%this.markCap;this.ages[idx]=0;
    const corners=[[a.x+ox,a.z+oz],[a.x-ox,a.z-oz],[b.x+ox,b.z+oz],[b.x-ox,b.z-oz]];
    [0,1,2,2,1,3].forEach((n,i)=>{
      const [x,z]=corners[n]!;
      this.vertices.set([x!,this.height(track,x!,z!,hint),z!],idx*18+i*3);
      this.colors.set([0.035,0.032,0.028,this.wet?0.65:0.88],idx*24+i*4);
    });
  }
  /** Called from the physics loop, not the smoke emission timer. The marks follow
   * distance travelled, so slow frames and normal service braking still leave trails. */
  recordTrail(track:BuiltTrack,vehicle:VehicleState,input:ControlState,grounded:boolean,hint:number):void {
    if(slipStrength(vehicle,input,grounded)<=0.06){this.trailConnected=false;return;}
    for(let k=0;k<2;k++){
      const side=k?1:-1;
      const x=vehicle.x+Math.sin(vehicle.yaw)*1.2+Math.cos(vehicle.yaw)*side*0.8;
      const z=vehicle.z+Math.cos(vehicle.yaw)*1.2-Math.sin(vehicle.yaw)*side*0.8;
      const next=this.trailPoint.set(x,0,z), prev=this.previous[k]!;
      const distance=Math.hypot(next.x-prev.x,next.z-prev.z);
      if(!this.trailConnected || distance>12){prev.copy(next);continue;}
      if(distance<MARK_STEP*0.55)continue;
      const steps=Math.ceil(distance/MARK_STEP);
      for(let i=0;i<steps;i++){
        this.trailStart.copy(prev).lerp(next,i/steps);
        this.trailEnd.copy(prev).lerp(next,(i+1)/steps);
        this.mark(track,this.trailStart,this.trailEnd,hint);
      }
      prev.copy(next);
    }
    this.trailConnected=true;
  }
  /** Shared bounded puff pool: exhaust is driven by throttle, not wheel slip. */
  emitExhaust(x:number,y:number,z:number,yaw:number,throttle:number):void {
    if(throttle<0.12)return;
    const puff=this.puffs[this.cursor]!;
    Object.assign(puff,{x:x+Math.sin(yaw)*1.75,y:y+0.38,z:z+Math.cos(yaw)*1.75,age:0,
      vx:Math.sin(yaw)*1.2,vz:Math.cos(yaw)*1.2,phase:this.cursor*2.39,strength:0.15+throttle*0.25});
    this.cursor=(this.cursor+1)%this.smokeCap;
  }
  update(track:BuiltTrack,vehicle:VehicleState,input:ControlState,grounded:boolean,hint:number,dt:number,active:boolean,record=true):void {
    if(dt<=0)return;
    if(record){if(active)this.recordTrail(track,vehicle,input,grounded,hint);else this.trailConnected=false;}
    const slip=active?slipStrength(vehicle,input,grounded):0;
    this.exhaustEmission+=dt;
    if(active && grounded && input.throttle>0.12 && input.brake<0.1 && this.exhaustEmission>=0.13){
      this.exhaustEmission=0;
      this.emitExhaust(vehicle.x,this.height(track,vehicle.x,vehicle.z,hint)-0.085,vehicle.z,vehicle.yaw,input.throttle);
    }
    this.emission+=dt;
    if(slip>0.06 && this.emission>=0.028+(1-slip)*0.045) {
      this.emission=0;
      for(let k=0;k<2;k++) {
        const side=k?1:-1;
        const x=vehicle.x+Math.sin(vehicle.yaw)*1.2+Math.cos(vehicle.yaw)*side*0.8;
        const z=vehicle.z+Math.cos(vehicle.yaw)*1.2-Math.sin(vehicle.yaw)*side*0.8;
        const y=this.height(track,x,z,hint);
        const puff=this.puffs[this.cursor]!;
        Object.assign(puff,{x,y:y+0.26,z,age:0,vx:Math.sin(vehicle.yaw)*2+side*0.3,vz:Math.cos(vehicle.yaw)*2,phase:this.cursor*2.39,strength:slip});
        this.cursor=(this.cursor+1)%this.smokeCap;
      }
      this.connected=true;
    } else if(slip<=0.06) {this.connected=false;this.emission=0;}
    let alive=0;
    for(let i=0;i<this.smokeCap;i++){
      const p=this.puffs[i]!;p.age+=dt;if(p.age>=0.95)continue;
      p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=dt*1.5;
      this.transform.position.set(p.x,p.y,p.z);
      this.transform.rotation.set(0,p.phase,p.age*0.5);
      this.transform.scale.setScalar((0.72+p.age*2.7)*(1-p.age/0.95)*(0.65+p.strength*0.55));
      this.transform.updateMatrix();this.smoke.setMatrixAt(alive++,this.transform.matrix);
    }
    this.smoke.count=alive;this.smoke.instanceMatrix.needsUpdate=true;
    let visible=false;
    this.activeMarks=0;
    for(let i=0;i<MARK_LIMIT;i++){
      this.ages[i]=Math.min(MARK_LIFE,this.ages[i]!+dt);
      const alpha=(this.wet?0.65:0.88)*Math.min(1,(MARK_LIFE-this.ages[i]!)/2);
      if(alpha>0){visible=true;this.activeMarks++;}
      for(let v=0;v<6;v++)this.colors[i*24+v*4+3]=alpha;
    }
    this.marks.visible=visible;
    this.marks.geometry.getAttribute('position').needsUpdate=true;
    this.marks.geometry.getAttribute('color').needsUpdate=true;
  }
}
