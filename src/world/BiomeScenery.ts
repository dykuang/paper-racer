import * as THREE from 'three';
import { createGround, type BuiltTrack } from './TrackBuilder';
import { createPaperMaterial, paperFoldUV, paperGroundUV, type PaperKind } from './PaperMaterial';

// Original geometry inspired by xikhar/papercraft: cross-slotted cards, stacked
// die-cut contours and clusters with clearings. No upstream code/assets are bundled.
export type Biome = 'island' | 'forest' | 'canyon';
export const BIOME_LABELS: Record<Biome, string> = { island: '海岛', forest: '森林', canyon: '荒原峡谷' };
export function trackBiome(id: string): Biome | undefined {
  return id === 'paper-loop' ? 'island' : id === 'fold-valley' ? 'forest' : id === 'kraft-canyon' ? 'canyon' : undefined;
}
export type PropKind = 'palm' | 'bush' | 'lighthouse' | 'hut' | 'pine' | 'birch' | 'hill' | 'cabin' | 'mesa' | 'cactus' | 'boulder' | 'arch';
export type ScenicProp = { kind: PropKind; x: number; z: number; radius: number; height: number; yaw: number };
type Island = { x: number; z: number; rx: number; rz: number };
export function islandBounds(track: BuiltTrack): Island {
  const xs = track.samples.map(s => s.position.x), zs = track.samples.map(s => s.position.z);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2, z = (Math.min(...zs) + Math.max(...zs)) / 2;
  const rx = Math.max(1, (Math.max(...xs) - Math.min(...xs)) / 2);
  const rz = Math.max(1, (Math.max(...zs) - Math.min(...zs)) / 2);
  const factor = Math.max(...track.samples.map(s => Math.hypot((s.position.x-x)/rx, (s.position.z-z)/rz))) + 58/Math.min(rx,rz);
  return { x, z, rx: rx*factor, rz: rz*factor };
}
function randomSource(seed: number) {
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed/4294967296; };
}
type Spec = readonly [PropKind, number, number, number, number]; // kind, count, radius, height, extra setback
const SPECS: Record<Biome, readonly Spec[]> = {
  island: [['lighthouse',2,7,22,9],['hut',7,5,6,4],['palm',95,3.4,9,0],['bush',75,1.8,2.8,0]],
  forest: [['hill',13,19,31,8],['cabin',5,6,8,1],['pine',150,3.7,13,0],['birch',65,3.1,10,0],['bush',85,1.7,2.6,0]],
  canyon: [['mesa',18,15,26,6],['arch',3,10,13,3],['boulder',52,3.5,5,0],['cactus',85,2.1,5.5,0],['bush',55,1.6,1.8,0]],
};
/** Fixed scenery per track, independent of obstacle seed and weather. Entire road
 * network is checked, not only the sample from which a candidate was generated. */
export function planBiomeScenery(track: BuiltTrack): ScenicProp[] {
  const biome = trackBiome(track.def.id);
  if (!biome) return [];
  const random = randomSource(biome === 'island' ? 7103 : biome === 'forest' ? 2309 : 8617);
  const props: ScenicProp[] = [];
  const island = biome === 'island' ? islandBounds(track) : undefined;
  for (const [kind, count, r, h, setback] of SPECS[biome]) {
    let accepted = 0;
    for (let attempt = 0; attempt < count*24 && accepted < count; attempt++) {
      const sample = track.samples[Math.floor(random()*(track.samples.length-1))]!;
      const side = random() < .5 ? -1 : 1;
      const size = .78+random()*.42, radius = r*size;
      const offset = track.def.width/2+12+radius+1+setback+random()*(kind === 'hill' || kind === 'mesa' ? 95 : 48);
      const x = sample.position.x+sample.right.x*offset*side, z = sample.position.z+sample.right.z*offset*side;
      const yaw = random()*Math.PI*2;
      const closest = track.project(new THREE.Vector3(x,0,z)).position;
      if (Math.hypot(x-closest.x,z-closest.z) < track.def.width/2+12+radius+.9) continue;
      if (island && Math.hypot((x-island.x)/island.rx,(z-island.z)/island.rz)+radius/Math.min(island.rx,island.rz) > .85) continue;
      if (props.some(p => Math.hypot(x-p.x,z-p.z)<radius+p.radius+1)) continue;
      props.push({kind,x,z,radius,height:h*size,yaw}); accepted++;
    }
  }
  return props;
}

function contour(island: Island, scale: number): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i=0;i<96;i++) {
    const a=i*Math.PI*2/96, r=scale*(1+.023*Math.sin(3*a+.7)+.012*Math.cos(7*a));
    const x=island.rx*r*Math.cos(a), y=-island.rz*r*Math.sin(a);
    if (i===0) shape.moveTo(x,y); else shape.lineTo(x,y);
  }
  shape.closePath(); return shape;
}
/** Sea is a visual paper surface at the original ground height. No physics changes. */
export function createBiomeGround(track: BuiltTrack): THREE.Group | undefined {
  if (trackBiome(track.def.id) !== 'island') return undefined;
  const root=new THREE.Group(); root.name='island-ground';
  const sea=createGround(0x73b6c6); sea.name='paper-sea'; sea.position.y=-.20; root.add(sea);
  const b=islandBounds(track);
  const layers: [string,number,number,number][]=[
    ['lagoon',1.10,1.045,0x8ecacb],['shallows',1.045,1,0xa9d8d0],
    ['sand',1,.925,0xe8d1a2],['island-land',.925,0,track.def.theme.grass],
  ];
  // Adjacent die-cut rings, not overlapping coplanar sheets (avoids z-fighting).
  for (const [name,scale,hole,color] of layers) {
    const shape=contour(b,scale);
    if(hole)shape.holes.push(new THREE.Path(contour(b,hole).getPoints()));
    const geo=new THREE.ShapeGeometry(shape); geo.rotateX(-Math.PI/2); paperGroundUV(geo,'landscape');
    const m=new THREE.Mesh(geo,createPaperMaterial('landscape',color)); m.name=name;
    m.position.set(b.x,-.035,b.z); m.receiveShadow=true; root.add(m);
  }
  const positions:number[]=[];
  for(let i=0;i<92;i++){
    const a=i*2.399963, r=1.13+(i%7)*.085;
    const x=b.x+Math.cos(a)*b.rx*r,z=b.z+Math.sin(a)*b.rz*r, w=2+i%5;
    positions.push(x-w,-.15,z,x,-.15,z+.5,x,-.15,z+.5,x+w,-.15,z);
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  const waves=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:0xe5efde,transparent:true,opacity:.8}));
  waves.name='paper-wave-ink';root.add(waves);
  return root;
}

type Batch = { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial; matrices: THREE.Matrix4[] };
const boxGeo=()=>new THREE.BoxGeometry(1,1,1);
const cylinderGeo=()=>new THREE.CylinderGeometry(.86,1,1,9);
const stratumGeo=()=>new THREE.CylinderGeometry(1,1,1,9);
function card(points: readonly [number,number][]): THREE.BufferGeometry {
  const s=new THREE.Shape(); points.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();
  const g=new THREE.ExtrudeGeometry(s,{depth:.035,bevelEnabled:false});g.translate(0,0,-.0175);return g;
}
const pineGeo=()=>card([[-.06,0],[-.06,.15],[-.42,.15],[-.25,.42],[-.34,.42],[-.15,.66],[-.22,.66],[0,1],[.22,.66],[.15,.66],[.34,.42],[.25,.42],[.42,.15],[.06,.15],[.06,0]]);
const leafGeo=()=>card([[0,0],[.32,.19],[.72,.20],[1,-.27],[.67,-.08],[.35,.04]]);
const broadGeo=()=>card([[-.07,0],[-.07,.3],[-.35,.36],[-.48,.6],[-.29,.86],[0,1],[.32,.87],[.46,.61],[.3,.36],[.07,.3],[.07,0]]);
const cactusGeo=()=>card([[-.11,0],[-.11,.37],[-.32,.37],[-.44,.5],[-.44,.77],[-.27,.77],[-.27,.54],[-.11,.54],[-.11,.96],[.01,1],[.13,.96],[.13,.42],[.30,.42],[.30,.68],[.47,.68],[.47,.39],[.32,.25],[.13,.25],[.13,0]]);
const archGeo=()=>card([[-1,0],[-.93,.76],[-.62,1], [.62,1],[.93,.76],[1,0],[.48,0],[.42,.59],[.21,.72],[-.21,.72],[-.42,.59],[-.48,0]]);
const roofGeo=()=>card([[-.6,0],[0,.48],[.6,0]]);
class PaperBatches {
  private readonly batches=new Map<string,Batch>();
  add(name:string,kind:PaperKind,color:number,geometry:()=>THREE.BufferGeometry,
    x:number,y:number,z:number,sx:number,sy:number,sz:number,yaw=0,roll=0) {
    const key=name+':'+color;
    let b=this.batches.get(key);
    if(!b){b={geometry:paperFoldUV(geometry(),kind),material:createPaperMaterial(kind,color),matrices:[]};this.batches.set(key,b);}
    const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,yaw,roll,'YXZ'));
    b.matrices.push(new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),q,new THREE.Vector3(sx,sy,sz)));
  }
  finish(root:THREE.Group) {
    for(const [name,b] of this.batches){
      const mesh=new THREE.InstancedMesh(b.geometry,b.material,b.matrices.length);
      mesh.name=name;b.matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));
      mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
      mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);
    }
  }
}
function buildProp(b:PaperBatches,p:ScenicProp) {
  const {kind,x,z,radius:r,height:h,yaw}=p;
  const box=(name:string,color:number,dx:number,y:number,dz:number,w:number,height:number,d:number,angle=0)=>
    b.add(name,'cardstock',color,boxGeo,x+dx*Math.cos(yaw)+dz*Math.sin(yaw),y,z-dx*Math.sin(yaw)+dz*Math.cos(yaw),w,height,d,yaw+angle);
  const disc=(name:string,color:number,y:number,rx:number,height:number,rz=rx)=>
    b.add(name,'cutEdge',color,cylinderGeo,x,y,z,rx,height,rz,yaw);
  switch(kind){
    case 'palm':
      b.add('palm-trunk','kraft',0xb48e59,cylinderGeo,x,h*.34,z,r*.10,h*.68,r*.10,yaw);
      for(let j=0;j<6;j++)b.add('palm-frond','cardstock',j%2?0x428968:0x70a66a,leafGeo,x,h*.69,z,r,h*.66,1,yaw+j*Math.PI/3);
      break;
    case 'pine': case 'birch': case 'bush': case 'cactus': {
      const geo=kind==='pine'?pineGeo:kind==='cactus'?cactusGeo:broadGeo;
      const palette=kind==='pine'?[0x315c50,0x507b56,0x658955]:kind==='birch'?[0x9da950,0x79984f]:kind==='cactus'?[0x507d62,0x749768]:[0x8d9e67,0x6c8a5b,0xa8aa70];
      const color=palette[Math.floor(yaw*10)%palette.length]!;
      if(kind==='pine'||kind==='birch')box(kind+'-stem',kind==='birch'?0xe2d8bd:0x937554,0,h*.18,0,r*.13,h*.36,r*.13);
      for(let j=0;j<2;j++)b.add(kind+'-cutout','cardstock',color,geo,x,0,z,r*2,h,Math.max(1,r*.9),yaw+j*Math.PI/2);
      break;
    }
    case 'hill': case 'mesa': {
      const palette=kind==='hill'?[0x82986c,0x6c875f,0x58775b,0x446a56]:[0xa8704c,0xd1a06f,0xb77e57,0xe2b587,0xc58e62];
      const n=kind==='hill'?9:7;
      for(let j=0;j<n;j++){
        const f=kind==='hill'?1-j*.085:1-j*.043;
        b.add(kind+'-stratum','cutEdge',palette[Math.min(palette.length-1,Math.floor(j*palette.length/n))]!,stratumGeo,x,h*(j+.5)/n,z,r*f,h/n,r*f*.85,yaw);
      }
      break;
    }
    case 'lighthouse':
      disc('lighthouse-base',0xc7af8a,h*.035,r*.78,h*.07);
      for(let j=0;j<6;j++)disc('lighthouse-band',j%2?0xd76f57:0xf4e7d0,h*(.07+(j+.5)*.13),r*(.36-j*.018),h*.13);
      disc('lighthouse-lantern',0xe9c77f,h*.89,r*.34,h*.16);
      b.add('lighthouse-cap','cardstock',0x9c5144,()=>new THREE.ConeGeometry(1,1,8),x,h*.98,z,r*.43,h*.12,r*.43,yaw);
      break;
    case 'hut': case 'cabin': {
      box(kind+'-base',0xc9af86,0,h*.05,0,r*1.35,h*.10,r*1.05);
      box(kind+'-wall',kind==='hut'?0xf0d5a4:0xb49167,0,h*.33,0,r*1.18,h*.56,r*.85);
      box(kind+'-door',0x725c49,0,h*.23,r*.435,r*.23,h*.37,.12);
      for(const side of [-1,1]){
        box(kind+'-window',0x557c79,side*r*.36,h*.43,r*.435,r*.24,h*.19,.12);
        b.add(kind+'-roof','cardstock',kind==='hut'?0xd17c57:0x536b54,boxGeo,x+side*r*.30*Math.cos(yaw),h*.70,z-side*r*.30*Math.sin(yaw),r*.81,.14,r*1.12,yaw,-side*.48);
      }
      for(const side of [-1,1])b.add(kind+'-gable','kraft',0xb49167,roofGeo,x+side*r*.425*Math.sin(yaw),h*.61,z+side*r*.425*Math.cos(yaw),r,(h*.09+r*.156)/.48,1,yaw);
      break;
    }
    case 'boulder':
      b.add('boulder-fold','kraft',0xb68b65,()=>new THREE.DodecahedronGeometry(1,0),x,h*.36,z,r*.8,h*.55,r*.72,yaw);
      break;
    case 'arch':
      for(let j=0;j<3;j++)b.add('arch-cutout','kraft',[0x9e694b,0xd5a477,0xbc865b][j]!,archGeo,
        x+(j-1)*.45*Math.sin(yaw),0,z+(j-1)*.45*Math.cos(yaw),r*.88,h,5,yaw);
      break;
  }
}
export function createBiomeScenery(track:BuiltTrack): THREE.Group | undefined {
  const biome=trackBiome(track.def.id);if(!biome)return undefined;
  const root=new THREE.Group();root.name='biome-'+biome;
  const b=new PaperBatches();
  for(const p of planBiomeScenery(track))buildProp(b,p);
  if(biome==='island'){
    const island=islandBounds(track);
    for(let i=0;i<8;i++){
      const a=(i+.4)*Math.PI/4,x=island.x+Math.cos(a)*island.rx*1.27,z=island.z+Math.sin(a)*island.rz*1.27;
      b.add('sailboat-hull','kraft',0xb67c51,boxGeo,x,.12,z,2.5,.6,6,a);
      b.add('sailboat-sail','cardstock',0xf6e9d1,()=>card([[0,0],[.85,0],[0,1]]),x,.7,z,4,6,1,a);
    }
  }
  b.finish(root);return root;
}
