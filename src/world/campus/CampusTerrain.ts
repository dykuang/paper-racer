import * as THREE from 'three';
import { createPaperMaterial } from '../PaperMaterial';
import { TOUR_BOUNDS } from './CampusTourData';
import { HILLS, NORTH_TEACH_RIDGE, LAKES, OPEN_SPACES, YIN_PARK, SHORE_X, shoreLine, insidePatch, MAIN_LAKE_WATER_Y, type Patch } from './CampusEnvironmentData';

// Die-cut nested paper contours: a relief assembled from sheets, never a smooth mesh.
function outline(rx:number,rz:number,phase:number) {
  const s=new THREE.Shape();
  for(let i=0;i<=64;i++){
    const a=i*Math.PI*2/64;
    const r=.91+.055*Math.sin(3*a+phase)+.03*Math.cos(5*a-phase);
    const x=rx*r*Math.cos(a),z=rz*r*Math.sin(a);
    if(i===0)s.moveTo(x,z);else s.lineTo(x,z);
  }
  s.closePath();return s;
}
function sheet(g:THREE.Group,shape:THREE.Shape,x:number,z:number,y:number,depth:number,face:THREE.Material,edge:THREE.Material) {
  const geo=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:12});
  const m=new THREE.Mesh(geo,[face,edge]);
  m.rotation.x=-Math.PI/2; m.position.set(x,y,z);m.receiveShadow=true;m.castShadow=true;
  g.add(m);return m;
}
function hill(g:THREE.Group,p:Patch,mats:THREE.Material[],edge:THREE.Material,index:number) {
  const layers=11,thick=p.height/layers;
  for(let i=0;i<layers;i++){
    const f=1-i*.075;
    sheet(g,outline(p.rx*f,p.rz*f,index*.7),p.x,p.z,i*thick,thick,mats[Math.min(mats.length-1,Math.floor(i*mats.length/layers))]!,edge);
  }
}
function lake(g:THREE.Group,p:Patch,mat:THREE.Material[],edge:THREE.Material,wave:THREE.Material,index:number) {
  const level=p.id==='ruohai'?MAIN_LAKE_WATER_Y-.325:0;
  for(let i=0;i<3;i++){
    const f=p.id==='ruohai'?1:1-i*(p.outline?.028:.105);
    const shape=p.outline?new THREE.Shape(p.outline.map(([x,z])=>new THREE.Vector2((x-p.x)*f,-(z-p.z)*f))):outline(p.rx*f,p.rz*f,index*.9);
    const m=sheet(g,shape,p.x,p.z,level+.035+i*.10,.09,mat[i]!,edge);
    if(p.outline)m.name=(p.id==='ruohai'?'main-lake':p.id==='wushui'?'qin-lake':p.id)+'-layer-'+i;
  }
  if(p.outline){
    const points=p.outline.map(([x,z])=>new THREE.Vector3(x,p.id==='ruohai'?0.015:.045,z));
    const geo=new THREE.BufferGeometry().setFromPoints(points);
    const bank=new THREE.LineLoop(geo,new THREE.LineBasicMaterial({color:0xf1e1bc}));
    bank.name=(p.id==='ruohai'?'main-lake':p.id==='wushui'?'qin-lake':p.id)+'-shoreline';g.add(bank);
  }
  // Printed, short ripples on the inner water sheet.
  const points:number[]=[];
  for(let row=-2;row<=2;row++) for(let col=-2;col<=2;col++){
    const x=col*p.rx*.21+(row%2)*p.rx*.06,z=row*p.rz*.21;
    if(p.outline){if(!insidePatch(p,p.x+x-p.rx*.075,p.z+z)||!insidePatch(p,p.x+x+p.rx*.075,p.z+z+1))continue;}
    else if((x/p.rx)**2+(z/p.rz)**2>.42)continue;
    points.push(p.x+x-p.rx*.065,level+.35,p.z+z,p.x+x+p.rx*.065,level+.35,p.z+z+1);
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  g.add(new THREE.LineSegments(geo,wave));
}
function coast(g:THREE.Group,mat:THREE.Material[],edge:THREE.Material,wave:THREE.Material) {
  const b=TOUR_BOUNDS;
  for(let layer=0;layer<4;layer++){
    const s=new THREE.Shape(),start=[-15,0,9,22][layer]!;
    for(let i=0;i<=60;i++){
      const z=b.minZ+(b.maxZ-b.minZ)*i/60,x=shoreLine(z)+start;
      if(i===0)s.moveTo(x,-z);else s.lineTo(x,-z);
    }
    s.lineTo(b.maxX,-b.maxZ);s.lineTo(b.maxX,-b.minZ);s.closePath();
    sheet(g,s,0,0,.025+layer*.085,.08,mat[layer]!,edge);
  }
  const p:number[]=[];
  for(let z=b.minZ+18;z<b.maxZ-18;z+=36)for(let k=0;k<3;k++){
    const x=SHORE_X+45+k*35;
    p.push(x,.4,z,x+10,.4,z+12,x+10,.4,z+12,x+12,.4,z+25);
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.add(new THREE.LineSegments(geo,wave));
}
export function createCampusTerrain() {
  const g=new THREE.Group();g.name='campus-terrain';
  const m=(color:number)=>createPaperMaterial('cardstock',color,{roughness:1});
  const edge=createPaperMaterial('cutEdge',0x7d9167);
  const greens=[0x9bb47d,0x86a36f,0x739564,0x64885e,0x527653].map(m);
  HILLS.forEach((p,i)=>{if(!NORTH_TEACH_RIDGE.includes(p))hill(g,p,greens,edge,i);});
  g.add(createTeachingRidge());
  const grass=createPaperMaterial('landscape',0x8fae6c,{roughness:1});
  for(const lawn of OPEN_SPACES){
    const shape=new THREE.Shape(lawn.outline!.map(([x,z])=>new THREE.Vector2(x-lawn.x,-(z-lawn.z))));
    const mesh=sheet(g,shape,lawn.x,lawn.z,.001,.005,grass,edge);
    mesh.name=lawn.id==='haiqin-lawn'?'haiqin-open-lawn':lawn.id;mesh.castShadow=false;
  }
  const pathMat=m(0xd8c9a6),park=YIN_PARK;
  for(const [w,d] of [[park.rx*1.65,2.8],[2.8,park.rz*1.8]]){
    const path=new THREE.Mesh(new THREE.BoxGeometry(w!,.035,d!),pathMat);path.position.set(park.x,.03,park.z);path.name='yin-park-path';g.add(path);
  }
  const flower=new THREE.Mesh(new THREE.CylinderGeometry(2.8,3,.15,24),m(0xb77c72));flower.position.set(park.x,.12,park.z);g.add(flower);
  const waters=[0xd5d4a8,0x94c3c4,0x6aa5b4].map(m);
  const waterEdge=m(0x8daeb0);
  const wave=new THREE.LineBasicMaterial({color:0xe1e9d6,transparent:true,opacity:.78});
  LAKES.forEach((p,i)=>lake(g,p,waters,waterEdge,wave,i));
  coast(g,[0xd8c5a1,0xadd2cc,0x78b4c5,0x559bad].map(m),waterEdge,wave);
  return g;
}

// Merge the overlapping foothills into one continuous surface rather than
// stacking intersecting coplanar paper slabs. Subtle contour bands retain
// the paper-atlas look. The footprint never extends beyond the hill patches.
export function teachingRidgeHeight(x:number,z:number){
  return Math.max(0,...NORTH_TEACH_RIDGE.map(p=>{
    const q=((x-p.x)/p.rx)**2+((z-p.z)/p.rz)**2;
    return p.height*Math.max(0,1-q)**1.5;
  }));
}
export function createTeachingRidge(){
  const minX=Math.min(...NORTH_TEACH_RIDGE.map(p=>p.x-p.rx)),maxX=Math.max(...NORTH_TEACH_RIDGE.map(p=>p.x+p.rx));
  const minZ=Math.min(...NORTH_TEACH_RIDGE.map(p=>p.z-p.rz)),maxZ=Math.max(...NORTH_TEACH_RIDGE.map(p=>p.z+p.rz));
  const nx=Math.ceil((maxX-minX)/3),nz=Math.ceil((maxZ-minZ)/3),pos:number[]=[],col:number[]=[];
  const greens=[0xa2b581,0x94ac74,0x86a069,0x77925e,0x6a8655,0x5d784d].map(c=>new THREE.Color(c));
  const point=(x:number,z:number)=>{const y=teachingRidgeHeight(x,z),c=greens[Math.min(greens.length-1,Math.floor(y/6))]!;pos.push(x,y+.006,z);col.push(c.r,c.g,c.b);};
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
    const a=minX+(maxX-minX)*i/nx,b=minX+(maxX-minX)*(i+1)/nx,c=minZ+(maxZ-minZ)*j/nz,d=minZ+(maxZ-minZ)*(j+1)/nz;
    if(![teachingRidgeHeight(a,c),teachingRidgeHeight(a,d),teachingRidgeHeight(b,c),teachingRidgeHeight(b,d)].some(y=>y>.01))continue;
    point(a,c);point(a,d);point(b,c);point(b,c);point(a,d);point(b,d);
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));geo.computeVertexNormals();
  const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));m.name='teaching-north-connected-ridge';m.receiveShadow=true;return m;
}
