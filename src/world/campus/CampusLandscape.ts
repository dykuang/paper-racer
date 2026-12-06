import * as THREE from 'three';
import {createPaperMaterial} from '../PaperMaterial';
import {CAMPUS_TREES,HAIQIN_LAWN,insideOpenSpace,insidePatch,insideEnvironment,roadsideStations,SPORTS_FIELD,SPORTS_ELEVATION,BASKETBALL_TERRACE,BASKETBALL_ELEVATION,type CampusBlock} from './CampusEnvironmentData';
import {insideLandmark} from './CampusLandmarkData';
import {TOUR_BOUNDS,tourRoadDistance} from './CampusTourData';
import {STREET_PROPS} from './CampusStreetScenery';
export type GardenDetail={id:string;x:number;z:number;yaw:number;w:number;h:number;kind:'grass'|'flower'};
function generateGarden(){
  let seed=5527;const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const out:GardenDetail[]=[];
  const safe=(x:number,z:number,r:number)=>tourRoadDistance(x,z)>8+r&&!insideEnvironment(x,z,r)&&!insideLandmark(x,z,r+2)&&
    !CAMPUS_TREES.some(t=>Math.hypot(t.x-x,t.z-z)<r+1.8)&&!STREET_PROPS.some(t=>Math.hypot(t.x-x,t.z-z)<r+1.8)&&
    out.every(p=>Math.hypot(p.x-x,p.z-z)>(p.w+r*2)*.5+1);
  const add=(x:number,z:number,kind:GardenDetail['kind'],w:number,h:number,yaw:number)=>{
    if(safe(x,z,w*.5))out.push({id:'garden-'+out.length,x,z,kind,w,h,yaw});
  };
  // Scattered short tufts only, with a few flower pockets along the margin.
  // Do not fill the intentionally open Haiqin lawn with large obstructions.
  const l=HAIQIN_LAWN;
  for(let i=0;i<240;i++){
    const x=l.x+(rng()*2-1)*l.rx,z=l.z+(rng()*2-1)*l.rz;
    if(!insidePatch(l,x,z)||!insidePatch(l,x-1,z)||!insidePatch(l,x+1,z)||!insidePatch(l,x,z-1)||!insidePatch(l,x,z+1))continue;
    if(out.length>=45)break;
    add(x,z,'grass',.8+rng()*1.1,.35+rng()*.35,rng()*Math.PI);
  }
  for(const p of roadsideStations(17)){
    for(const side of [-1,1]){
      if(out.length>=460)break;
      const off=15+rng()*9,x=p.x-p.uz*off*side,z=p.z+p.ux*off*side;
      const flower=rng()<.19;
      if(flower&&insideOpenSpace(x,z,4))continue;
      add(x,z,flower?'flower':'grass',flower?3.4+rng()*1.7:1.2+rng()*1.8,flower?.85:.35+rng()*.6,Math.atan2(-p.uz,p.ux)+rng()*.6);
    }
  }
  return out;
}
export const GARDEN_DETAILS=generateGarden();
// Low cardstock tufts: disconnected blades share one extruded geometry.
export const GRASS_OUTLINE:readonly (readonly [number,number])[]=[[-.5,0],[-.47,.55],[-.28,.16],[-.25,.90],[-.10,.25],[0,1],[.13,.22],[.32,.80],[.31,.16],[.5,.50],[.48,0]];
export const FLOWER_OUTLINE:readonly (readonly [number,number])[]=[[-.5,0],[-.46,.43],[-.39,.52],[-.49,.65],[-.36,.80],[-.23,.70],[-.16,.54],[-.08,.65],[-.17,.85],[0,1],[.16,.85],[.08,.65],[.20,.54],[.27,.72],[.40,.80],[.49,.65],[.39,.50],[.47,.43],[.5,0]];
export function createGardenDetails(){
  const root=new THREE.Group();root.name='campus-grass-and-flowerbeds';
  const green=createPaperMaterial('cardstock',0x729b52),light=createPaperMaterial('cardstock',0xa6ba67),edge=createPaperMaterial('cutEdge',0x5f7741);
  const soil=createPaperMaterial('cardstock',0x9a7750),rim=createPaperMaterial('cardstock',0xd4ba8b);
  const petals=[0xe4ab7d,0xe6cb76,0xc87979].map(c=>createPaperMaterial('cardstock',c));
  const dummy=new THREE.Object3D();
  const batch=(name:string,geo:THREE.BufferGeometry,mat:THREE.Material|THREE.Material[],items:{x:number;y:number;z:number;w:number;h:number;d:number;yaw:number}[])=>{
    if(!items.length){geo.dispose();return;}
    const mesh=new THREE.InstancedMesh(geo,mat,items.length);mesh.name=name;
    items.forEach((p,i)=>{dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(0,p.yaw,0);dummy.scale.set(p.w,p.h,p.d);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
    mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.receiveShadow=true;root.add(mesh);
  };
  const grass=GARDEN_DETAILS.filter(p=>p.kind==='grass'),flowers=GARDEN_DETAILS.filter(p=>p.kind==='flower');
  const card=(pts:typeof GRASS_OUTLINE)=>{const g=new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x,y])=>new THREE.Vector2(x,y))),{depth:.035,bevelEnabled:false});g.translate(0,0,-.0175);return g;};
  batch('grass-cut-blades',card(GRASS_OUTLINE),[green,edge],grass.flatMap(p=>[0,Math.PI/2].map((a,i)=>({...p,y:.025,d:1,yaw:p.yaw+a,h:p.h*(i?.78:1)}))));
  batch('flowerbed-rims',new THREE.CylinderGeometry(.5,.5,1,12),rim,flowers.map(p=>({...p,y:.11,h:.22,d:p.w*.56})));
  batch('flowerbed-soil',new THREE.CylinderGeometry(.5,.5,1,12),soil,flowers.map(p=>({...p,y:.23,w:p.w*.88,h:.06,d:p.w*.48})));
  batch('flowerbed-leaves',card(GRASS_OUTLINE),[light,edge],flowers.flatMap(p=>[0,Math.PI/2].map(a=>({...p,y:.25,d:1,h:.52,yaw:p.yaw+a}))));
  for(let color=0;color<3;color++){
    const blooms=flowers.flatMap((p,i)=>Array.from({length:5},(_,j)=>{const a=j*Math.PI*2/5+p.yaw;return {x:p.x+Math.cos(a)*p.w*.28,z:p.z+Math.sin(a)*p.w*.14,y:.55+(j%2)*.17,w:.35,h:.35,d:.35,yaw:a};}).filter((_,j)=>(i+j)%3===color));
    batch('flower-petals-'+color,new THREE.IcosahedronGeometry(.5,0),petals[color]!,blooms);
  }
  return root;
}
/** Raised field terrace stays inside the original sports collision footprint.
 * Top is the existing track/football pitch. No change to road or vehicle grade. */
export function createSportsTerrace(topMaterial?:THREE.Material){
  const b=SPORTS_FIELD,g=new THREE.Group();g.name='campus-sports-terrace';g.position.set(b.x,0,b.z);g.rotation.y=b.yaw;
  const layers=5,step=SPORTS_ELEVATION/layers;
  const mats=[0x9d8b68,0xa79d76,0xaaa67c,0x94a572,0x8fa36b].map(c=>createPaperMaterial('cardstock',c));
  for(let i=0;i<layers;i++){
    const f=1-i*.009;
    const width=b.width*f,depth=b.depth*f,notch=b.width*.065,notchDepth=b.depth*.105;
    const m=new THREE.Mesh(new THREE.BoxGeometry(width-notch,step,depth),mats[i]!);
    m.position.set(notch/2,(i+.5)*step,0);m.name='sports-retaining-layer-'+i;m.receiveShadow=true;g.add(m);
    const side=new THREE.Mesh(new THREE.BoxGeometry(notch,step,depth-notchDepth),mats[i]!);
    side.position.set(-width/2+notch/2,(i+.5)*step,notchDepth/2);g.add(side);
  }
  // A narrow stepped access strip within the reserved footprint.
  const stairs=new THREE.Group();stairs.name='sports-terrace-stairs';
  const count=12,stepMat=mats[0]!;
  for(let i=0;i<count;i++){
    const h=SPORTS_ELEVATION*(i+1)/count;
    const m=new THREE.Mesh(new THREE.BoxGeometry(b.width*.065,h,b.depth*.008),stepMat);
    m.position.set(-b.width*.4675,h/2,-b.depth*.48+(i+.5)*b.depth*.008);stairs.add(m);
  }g.add(stairs);
  if(topMaterial){
    const w=b.width*.964,d=b.depth*.964,geo=new THREE.PlaneGeometry(w,d);geo.rotateX(-Math.PI/2);
    const pos=geo.getAttribute('position'),uv=geo.getAttribute('uv'),bounds=TOUR_BOUNDS;
    for(let i=0;i<uv.count;i++){const x=pos.getX(i),z=pos.getZ(i),wx=b.x+x*Math.cos(b.yaw)+z*Math.sin(b.yaw),wz=b.z-x*Math.sin(b.yaw)+z*Math.cos(b.yaw);
      uv.setXY(i,(wx-bounds.minX)/bounds.width,1-(wz-bounds.minZ)/bounds.depth);}
    uv.needsUpdate=true;const top=new THREE.Mesh(geo,topMaterial);top.position.y=SPORTS_ELEVATION+.02;top.name='sports-terrace-printed-pitch';g.add(top);
  }
  return g;
}

export function createBasketballTerrace(topMaterial?:THREE.Material){
  const p=BASKETBALL_TERRACE,g=new THREE.Group();g.name='campus-basketball-terrace';g.position.set(p.x,0,p.z);
  const mats=[0x9e8d76,0xb2a387,0xbab29b,0x8fa36b].map(c=>createPaperMaterial('cardstock',c));
  const height=BASKETBALL_ELEVATION,w=p.rx*2,d=p.rz*2;
  for(let i=0;i<4;i++){
    const m=new THREE.Mesh(new THREE.BoxGeometry(w-3,height/4,d),mats[i]!);
    m.position.set(1.5,(i+.5)*height/4,0);m.name='basketball-retaining-layer-'+i;m.receiveShadow=true;g.add(m);
    const edge=new THREE.Mesh(new THREE.BoxGeometry(3,height/4,d-20),mats[i]!);
    edge.position.set(-w/2+1.5,(i+.5)*height/4,10);g.add(edge);
  }
  const stairs=new THREE.Group();stairs.name='basketball-access-stairs';
  for(let i=0;i<16;i++){
    const h=height*(i+1)/16,m=new THREE.Mesh(new THREE.BoxGeometry(3,h,1.25),mats[0]!);
    m.position.set(-w/2+1.5,h/2,-d/2+(i+.5)*1.25);stairs.add(m);
  }g.add(stairs);
  if(topMaterial){
    const geo=new THREE.PlaneGeometry(w-3,d);geo.rotateX(-Math.PI/2);geo.translate(1.5,0,0);
    const pos=geo.getAttribute('position'),uv=geo.getAttribute('uv'),bounds=TOUR_BOUNDS;
    for(let i=0;i<uv.count;i++)uv.setXY(i,(p.x+pos.getX(i)-bounds.minX)/bounds.width,1-(p.z+pos.getZ(i)-bounds.minZ)/bounds.depth);
    uv.needsUpdate=true;const top=new THREE.Mesh(geo,topMaterial);top.position.y=height+.02;top.name='basketball-terrace-printed-courts';g.add(top);
  }return g;
}
