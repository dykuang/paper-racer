import {campusGroundHeight} from './CampusGround';
import * as THREE from 'three';
import {createPaperMaterial} from '../PaperMaterial';
import {CAMPUS_TREES,HAIQIN_LAWN,insideOpenSpace,insidePatch,insideEnvironment,roadsideStations,SPORTS_FIELD,SPORTS_ELEVATION,BASKETBALL_TERRACE,BASKETBALL_ELEVATION,SPORTS_APRON,BASKETBALL_APRON,type CampusBlock} from './CampusEnvironmentData';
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
    items.forEach((p,i)=>{dummy.position.set(p.x,p.y+campusGroundHeight(p.x,p.z),p.z);dummy.rotation.set(0,p.yaw,0);dummy.scale.set(p.w,p.h,p.d);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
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
// Flat playing surface, continuous grassy embankment. The perimeter drops
// linearly from the crest to the surrounding ground, with no vertical cliff.
export function slopeElevation(dx:number,dz:number,w:number,d:number,height:number,apron:{x:number;z:number}){
  const t=Math.max(0,(Math.abs(dx)-w/2)/apron.x,(Math.abs(dz)-d/2)/apron.z);
  return height*Math.max(0,1-t);
}
function createFieldSlope(name:string,x:number,z:number,w:number,d:number,height:number,apron:{x:number;z:number},topMaterial?:THREE.Material){
  const g=new THREE.Group();g.name=name;g.position.set(x,0,z);
  const pos:number[]=[],colors:number[]=[],uv:number[]=[];
  const b=TOUR_BOUNDS,green=new THREE.Color(0x8fa46d),toe=new THREE.Color(0xa9b98b);
  const point=(u:number,v:number)=>{const y=slopeElevation(u,v,w,d,height,apron),c=toe.clone().lerp(green,y/height);pos.push(u,y,v);colors.push(c.r,c.g,c.b);uv.push((x+u-b.minX)/b.width,1-(z+v-b.minZ)/b.depth);};
  const xs=[-w/2-apron.x,-w/2-apron.x*.75,-w/2-apron.x*.5,-w/2-apron.x*.25,-w/2,w/2,w/2+apron.x*.25,w/2+apron.x*.5,w/2+apron.x*.75,w/2+apron.x];
  const zs=[-d/2-apron.z,-d/2-apron.z*.75,-d/2-apron.z*.5,-d/2-apron.z*.25,-d/2,d/2,d/2+apron.z*.25,d/2+apron.z*.5,d/2+apron.z*.75,d/2+apron.z];
  for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
    const a=xs[i-1]!,c=xs[i]!,q=zs[j-1]!,v=zs[j]!;
    point(a,q);point(a,v);point(c,q);point(c,q);point(a,v);point(c,v);
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide}));mesh.name=name+'-continuous-grass-slope';mesh.receiveShadow=true;g.add(mesh);
  if(topMaterial){
    const topGeo=new THREE.PlaneGeometry(w,d);topGeo.rotateX(-Math.PI/2);
    const p=topGeo.getAttribute('position'),t=topGeo.getAttribute('uv');
    for(let i=0;i<t.count;i++)t.setXY(i,(x+p.getX(i)-b.minX)/b.width,1-(z+p.getZ(i)-b.minZ)/b.depth);
    t.needsUpdate=true;const top=new THREE.Mesh(topGeo,topMaterial);top.position.y=height+.02;top.name=name+'-printed-pitch';g.add(top);
  }
  // Pedestrian access follows the long southern slope, rather than a tall
  // retaining wall. Shallow treads are visual only; playing areas remain flat.
  const steps=new THREE.Group();steps.name=name+'-stairs';const stepMat=createPaperMaterial('cardstock',0xc9bda1);
  const n=24;
  for(let i=0;i<n;i++){
    const h=height*(i+1)/n,len=apron.z/n;
    const step=new THREE.Mesh(new THREE.BoxGeometry(2.4,.12,len+.015),stepMat);
    step.position.set(-w*.46,h-.06,d/2+apron.z-(i+.5)*len);steps.add(step);
  }g.add(steps);return g;
}
export function createSportsTerrace(topMaterial?:THREE.Material){
  const b=SPORTS_FIELD;return createFieldSlope('campus-sports-terrace',b.x,b.z,b.width,b.depth,SPORTS_ELEVATION,SPORTS_APRON,topMaterial);
}
export function createBasketballTerrace(topMaterial?:THREE.Material){
  const p=BASKETBALL_TERRACE;return createFieldSlope('campus-basketball-terrace',p.x,p.z,p.rx*2,p.rz*2,BASKETBALL_ELEVATION,BASKETBALL_APRON,topMaterial);
}
