import * as THREE from 'three';
import type { BuiltTrack } from './TrackBuilder';
import { refreshTrackMeshes } from './TrackBuilder';
import type { FoldZone } from './TrackData';

const PERIOD=20;
const CLEARANCE=12;
export function foldLevel(clock:number):number {
  const t=((clock%PERIOD)+PERIOD)%PERIOD;
  const smooth=(x:number)=>x*x*(3-2*x);
  return t<8?0:t<10?smooth((t-8)/2):t<18?1:1-smooth((t-18)/2);
}
export function foldWarning(clock:number):boolean {
  const t=((clock%PERIOD)+PERIOD)%PERIOD;
  return (t>=5&&t<10)||(t>=15&&t<20);
}
/** Two planar-looking paper facets, with rounded hinge and tapered feet. */
export function foldProfile(t:number,zone:FoldZone):number {
  const u=Math.abs(t-zone.center)/zone.halfWidth;
  if(u>=1)return 0;
  if(u<.12)return (.88-u*u/.24)/.88;
  if(u>.88)return (1-u)*(1-u)/.24/.88;
  return (.94-u)/.88;
}
type ZoneState={zone:FoldZone; clock:number; level:number; blocked:boolean; strip:THREE.Mesh; markers:THREE.Mesh[]};
export class FoldTrack {
  readonly root=new THREE.Group();
  private readonly base:number[];
  private readonly zones:ZoneState[];
  private dirty=false;
  constructor(readonly track:BuiltTrack,private readonly roads:THREE.Group) {
    this.root.name='fold-mechanisms';
    this.base=track.samples.map(s=>s.position.y);
    this.zones=(track.def.folds??[]).map(zone=>{
      const geometry=new THREE.BufferGeometry();
      const start=Math.ceil((zone.center-zone.halfWidth)*(track.samples.length-1));
      const end=Math.floor((zone.center+zone.halfWidth)*(track.samples.length-1));
      const positions:number[]=[],indices:number[]=[];
      for(let i=start;i<=end;i++){
        const sample=track.samples[i]!;
        for(const side of [-1,1])positions.push(sample.position.x+sample.right.x*track.def.width*.48*side,sample.position.y+.046,sample.position.z+sample.right.z*track.def.width*.48*side);
        if(i>start){const a=(i-start-1)*2;indices.push(a,a+1,a+2,a+1,a+3,a+2);}
      }
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setIndex(indices);
      geometry.computeVertexNormals();
      const strip=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0xc4ae84,side:THREE.DoubleSide,roughness:1,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
      strip.name='fold-paper-facets';strip.userData.start=start;this.root.add(strip);
      const markers:THREE.Mesh[]=[];
      for(const t of [zone.center-zone.halfWidth-.018,zone.center+zone.halfWidth+.018]){
        const sample=track.samples[Math.round(t*(track.samples.length-1))]!;
        for(const side of [-1,1]){
          const marker=new THREE.Mesh(new THREE.BoxGeometry(.28,2.5,1.5),new THREE.MeshStandardMaterial({color:0xc68d45,emissive:0x231507,roughness:1}));
          marker.position.copy(sample.position).addScaledVector(sample.right,side*(track.def.width/2+.65));marker.position.y+=1.25;
          marker.rotation.y=Math.atan2(-sample.tangent.x,-sample.tangent.z);
          marker.name='fold-warning-post';this.root.add(marker);markers.push(marker);
        }
      }
      if(zone.triggered){
        const sample=track.samples[Math.round((zone.center-.10)*(track.samples.length-1))]!;
        const pad=new THREE.Mesh(new THREE.BoxGeometry(track.def.width*.82,.05,2.4),new THREE.MeshStandardMaterial({color:0xb66a35,roughness:1}));
        pad.name='jump-trigger-pad';pad.position.copy(sample.position);pad.position.y+=.07;
        pad.rotation.order='YXZ';pad.rotation.y=Math.atan2(-sample.tangent.x,-sample.tangent.z);pad.rotation.x=Math.asin(sample.tangent.y);this.root.add(pad);
      }
      // All levels start flat; stagger warning clocks without an initial jump.
      return {zone,clock:zone.triggered?0:zone.phase%8,level:0,blocked:false,strip,markers};
    });
  }
  /** Pressure trigger on the main road, roughly 100 m before the jump crest. */
  triggerJump(distance:number,speed:number,onMain=true):void{
    if(!onMain||speed<=2)return;
    const t=((distance%this.track.length)+this.track.length)%this.track.length/this.track.length;
    for(const s of this.zones)if(s.zone.triggered&&s.clock===0&&t>s.zone.center-.115&&t<s.zone.center-.085)s.clock=8;
  }
  get levels():number[]{return this.zones.map(z=>z.level);}
  /** Distances use the original course length; cars in either direction lock the hinge. */
  step(dt:number, occupiedDistances:readonly number[]):void {
    if(dt<=0)return;
    for(const state of this.zones){
      const {zone}=state;
      if(zone.triggered&&state.clock===0)continue;
      const next=state.clock+dt, level=foldLevel(next);
      const occupied=occupiedDistances.some(s=>{
        const t=((s%this.track.length)+this.track.length)%this.track.length/this.track.length;
        const delta=Math.abs(t-zone.center);
        return Math.min(delta,1-delta)<=zone.halfWidth+ (CLEARANCE+3)/this.track.length;
      });
      state.blocked=occupied&&Math.abs(level-state.level)>1e-8;
      if(state.blocked)continue;
      state.clock=zone.triggered&&next>=PERIOD?0:next%PERIOD;
      if(Math.abs(level-state.level)<1e-8)continue;
      state.level=level;this.dirty=true;
      const n=this.track.samples.length-1;
      const start=Math.max(1,Math.floor((zone.center-zone.halfWidth)*n)-1),end=Math.min(n-1,Math.ceil((zone.center+zone.halfWidth)*n)+1);
      for(let i=start;i<=end;i++)this.track.samples[i]!.position.y=this.base[i]!+zone.height*level*foldProfile(i/n,zone);
      for(let i=start;i<=end;i++)this.track.samples[i]!.tangent.copy(this.track.samples[i+1]!.position).sub(this.track.samples[i-1]!.position).normalize();
    }
  }
  /** Mesh upload once per rendered frame, after all fixed simulation steps. */
  syncVisuals(reduced=false):void {
    if(this.dirty){
      refreshTrackMeshes(this.track,this.roads);
      for(const state of this.zones){
        const a=state.strip.geometry.getAttribute('position'),start=state.strip.userData.start as number;
        for(let i=0;i<a.count;i++)a.setY(i,this.track.samples[start+Math.floor(i/2)]!.position.y+.046);
        a.needsUpdate=true;state.strip.geometry.computeVertexNormals();state.strip.geometry.computeBoundingSphere();
      }
      this.dirty=false;
    }
    for(const s of this.zones){
      const warning=foldWarning(s.clock)||s.blocked;
      const color=s.blocked?0x438b71:warning?0xe38734:s.level>.5?0xd3a467:0xb9a78c;
      (s.strip.material as THREE.MeshStandardMaterial).color.setHex(color);
      for(const m of s.markers){
        const mat=m.material as THREE.MeshStandardMaterial;
        mat.color.setHex(color);mat.emissive.setHex(warning?0x9b3d0b:0x231507);
        mat.emissiveIntensity=warning&&!reduced?.65+.35*Math.sin(s.clock*8):.35;
      }
    }
  }
  message(distance:number):string {
    const t=((distance%this.track.length)+this.track.length)%this.track.length/this.track.length;
    const jump=this.zones.find(s=>s.zone.triggered&&t>s.zone.center-.125&&t<s.zone.center-.045);
    if(jump)return jump.clock===0?'橙色踏板 · 触发跳台':'跳台已触发 · 注意前方坡度';
    const nearest=this.zones.find(s=>Math.abs(s.zone.center-t)<s.zone.halfWidth+70/this.track.length);
    if(!nearest)return '';
    return nearest.blocked?'折叠机关 · 通行保护':foldWarning(nearest.clock)?'前方折叠机关 · 注意坡度':nearest.level>.5?'折叠坡道 · 控制车速':'折叠机关 · 平坦通行';
  }
}
