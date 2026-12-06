import {sunStatue} from './SunStatue';
import * as THREE from 'three';
import { haiqin,canteen,music,hanlinPlan } from './CampusArchitecture';
import { basketball,sportsField,footballPitch,jinTower,jinFood,tennis,pool,angledGym } from './CampusNorthDistrict';
import { CAMPUS_BLOCKS, fieldElevation, type CampusBlock } from '../CampusEnvironmentData';
import { box, boxes, foldedPlate, foldedRoof, place, type Box, type Palette } from './PaperBuildingKit';

export function wing(g:THREE.Group,p:Palette,x:number,z:number,w:number,d:number,h:number,red:boolean) {
  box(g,p.edge,x,.32,z,w+.8,.64,d+.8);
  box(g,red?p.red:p.ivory,x,(h+.64)/2,z,w,h-.64,d);
  const windows:Box[]=[],frames:Box[]=[],lintels:Box[]=[];
  const rows=Math.max(3,Math.floor(h/3.5)),cols=Math.max(3,Math.floor(w/3.2));
  for(const side of [-1,1])for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
    const xx=x-w/2+(col+.5)*w/cols, yy=1.2+(row+.5)*(h-2)/rows,zz=z+side*(d/2+.13);
    frames.push([xx,yy,zz,1.9,2.15,.32]);
    windows.push([xx,yy,zz+side*.20,1.36,1.65,.18]);
    lintels.push([xx,yy-1.05,zz+side*.25,2.05,.22,.55]);
  }
  boxes(g,p.white,frames);boxes(g,p.glass,windows);boxes(g,p.edge,lintels);
  box(g,p.white,x,h-.15,z,w+.4,.38,d+.4);
  foldedRoof(g,p,x,h,z,w+.8,d+.8,red?Math.min(4,d*.23):1.5);
}
// Special landmarks are built as distinct cut/fold structures. Coordinates are
// local to the reserved block footprint, including roof overhangs and stairs.
function gym(g:THREE.Group,p:Palette,b:CampusBlock) {
  const w=b.width,d=b.depth,h=b.height;
  // 2017 multi-purpose gym: stepped low mass, sloping green roof, broad entrance
  // and recessed facade, rather than the older blue barrel-roof sports hall.
  box(g,p.stone,0,.4,0,w,.8,d);
  box(g,p.ivory,0,h*.32,-d*.08,w*.86,h*.64,d*.72);
  box(g,p.shadow,0,h*.23,d*.34,w*.70,h*.40,d*.13);
  box(g,p.ivory,0,h*.59,d*.29,w*.88,h*.15,d*.26);
  const pil:Box[]=[],glass:Box[]=[];
  for(let i=0;i<12;i++){
    const x=-w*.42+i*w*.84/11;
    pil.push([x,h*.22,d*.405,.55,h*.43,.8]);
    glass.push([x,h*.41,-d*.447,w*.05,h*.28,.35]);
  }
  boxes(g,p.white,pil);boxes(g,p.glass,glass);
  box(g,p.edge,0,h*.67,-d*.12,w*.92,.45,d*.68);
  box(g,p.roof,0,h*.70,-d*.12,w*.91,.5,d*.67);
  box(g,p.ivory,0,h*.79,-d*.18,w*.58,h*.18,d*.42);
  box(g,p.roof,0,h*.90,-d*.18,w*.60,.6,d*.44);
  const ramp=new THREE.Mesh(new THREE.BoxGeometry(w*.31,.42,d*.45),[p.edge,p.edge,p.roof,p.roof,p.edge,p.edge]);
  ramp.position.set(-w*.29,h*.35,d*.13);ramp.rotation.x=.35;ramp.castShadow=ramp.receiveShadow=true;g.add(ramp);
  for(let i=0;i<7;i++)box(g,p.stone,w*.26,.14+i*.23,d*.45-i*d*.023,w*.25,.28,d*.055);
}
function tianqin(g:THREE.Group,p:Palette,b:CampusBlock) {
  const w=b.width,d=b.depth,h=b.height;
  // The aerial shows a Y-like three-wing footprint: north stem, southwest
  // and southeast arms. Each wing is a separate rigid folded cardstock box.
  const hub=new THREE.Group();g.add(hub);
  box(hub,p.red,0,h*.42,0,w*.23,h*.84,d*.25);
  box(hub,p.edge,0,h*.86,0,w*.25,.55,d*.27);
  box(hub,p.roof,0,h*.89,0,w*.23,.65,d*.25);
  for(let i=0;i<3;i++){
    const arm=new THREE.Group();arm.name='tianqin-wing-'+(i+1);
    arm.rotation.y=i*Math.PI*2/3;g.add(arm);
    const length=d*.39,center=-d*.245;
    wing(arm,p,0,center,w*.20,length,h*(i===0?.90:.73),true);
    // wing() takes local x,z; facade edges and roof are authored upright.
    box(arm,p.white,0,h*(i===0?.90:.73)+.8,center,w*.13,.25,length*.53);
  }
  box(g,p.stone,0,.15,d*.10,w*.20,.30,d*.19);
  box(g,p.ivory,0,2.2,d*.13,w*.18,4.4,.50);
  g.userData.planShape='three-radial-wings';
}
function tongyuan(g:THREE.Group,p:Palette,b:CampusBlock){
  const w=b.width,d=b.depth,h=b.height;
  box(g,p.edge,0,.3,0,w+.5,.6,d+.5);
  box(g,p.ivory,0,h/2,0,w,h,d);
  const panels:Box[]=[],rails:Box[]=[],bands:Box[]=[];
  const rows=Math.max(4,Math.floor(h/3.3)),cols=7;
  for(const side of [-1,1])for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
    const x=(col-(cols-1)/2)*w*.86/cols,y=(row+.5)*h/rows;
    panels.push([x,y,side*(d/2+.04),w*.09,1.65,.25]);
    rails.push([x,y-.75,side*(d/2+.34),w*.11,.36,.2]);
    bands.push([x,y-1,side*(d/2+.16),w*.12,.18,.55]);
  }
  boxes(g,p.glass,panels);boxes(g,p.white,rails);boxes(g,p.edge,bands);
  for(const side of [-1,1])box(g,p.stone,side*w*.46,h/2,0,w*.08,h,d+.2);
  box(g,p.edge,0,h+.16,0,w+.5,.32,d+.5);
  box(g,p.white,0,h+.43,0,w+.65,.22,d+.65);
  box(g,p.stone,0,h+.75,0,w*.42,.42,d*.52);
  g.userData.planShape='tongyuan-flat-roof-bar';
}
function academician(g:THREE.Group,p:Palette,b:CampusBlock) {
  // Low three-storey residence, not an academic Haiqin block. No verified
  // as-built facade photograph: simplified neutral villa interpretation.
  const w=b.width,d=b.depth,h=b.height;
  for(const side of [-1,1]){
    wing(g,p,side*w*.24,-d*.06,w*.43,d*.68,h*.77,false);
    box(g,p.stone,side*w*.24,.3,d*.32,w*.42,.6,d*.19);
    box(g,p.red,side*w*.24,1.7,d*.295,w*.12,3.4,.5);
    for(let row=0;row<2;row++){
      box(g,p.white,side*w*.24,3.1+row*2.6,d*.30,w*.29,.20,d*.11);
      box(g,p.glassLight,side*w*.24,3.65+row*2.6,d*.35,w*.27,.65,.22);
    }
  }
}
function hanlin(g:THREE.Group,p:Palette,b:CampusBlock) {
  const w=b.width,d=b.depth,h=b.height;
  // Modern academic courtyard wings and raised bridge, differentiated from the
  // Haiqin U-shaped group. This is a representative rather than cadastral model.
  for(const side of [-1,1])wing(g,p,side*w*.31,0,w*.34,d*.90,h*(side===1?.92:1),true);
  wing(g,p,0,-d*.34,w*.29,d*.25,h*.75,true);
  box(g,p.ivory,0,h*.47,d*.16,w*.31,3.0,d*.24);
  box(g,p.glass,0,h*.47,d*.288,w*.28,1.9,.3);
  box(g,p.stone,0,.12,0,w*.26,.24,d*.60);
}
function dorm(g:THREE.Group,p:Palette,b:CampusBlock) {
  const w=b.width,d=b.depth,h=b.height,li=b.district==='荔园',rong=b.district==='榕园';
  wing(g,p,0,0,w,d,h,false);
  for(const side of [-1,1])box(g,li?p.orange:rong?p.red:p.stone,side*(w/2-1.3),h/2,0,1.7,h,d+.3);
  box(g,p.glassLight,0,1.9,d/2+.2,3.2,3.2,.7);
  const balconies:Box[]=[],rails:Box[]=[];
  for(let row=1;row<Math.floor(h/3.5);row++)for(let i=0;i<(li?5:4);i++){
    const cols=li?5:4,x=(i-(cols-1)/2)*w/(cols+1),y=row*3.5;
    balconies.push([x,y,d/2+.34,w/(cols+1)*.78,.20,.68]);
    rails.push([x,y+.48,d/2+.63,w/(cols+1)*.74,.75,.16]);
  }
  boxes(g,p.white,balconies);boxes(g,li?p.stone:p.glassLight,rails);
}
function rongyuanFeature(g:THREE.Group,p:Palette,b:CampusBlock){
  const w=b.width,d=b.depth,h=b.height;
  if(b.kind==='rong-plaza'){
    for(let i=0;i<4;i++){
      const r=Math.min(w,d)*(.49-i*.105),m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,.06,48),i%2?p.ivory:p.stone);
      m.position.y=.06+i*.06;g.add(m);
    }
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,mark=new THREE.Mesh(new THREE.BoxGeometry(.32,.04,Math.min(w,d)*.37),p.edge);
      mark.position.set(Math.sin(a)*w*.28,.32,Math.cos(a)*d*.28);mark.rotation.y=a;g.add(mark);
    }
    g.userData.planShape='rongyuan-concentric-plaza';return;
  }
  if(b.kind==='rong-arc'){
    for(let i=0;i<7;i++){
      const t=(i-3)/3,part=new THREE.Group();part.position.set(t*w*.41,0,d*(.28-.50*t*t));part.rotation.y=Math.atan(-t*d*.85/w);g.add(part);
      wing(part,p,0,0,w*.15,d*.47,h*(.84+.12*Math.abs(t)),false);
    }g.userData.planShape='rongyuan-curved-west-wing';
  }else{
    for(let i=0;i<5;i++){
      const a=(i-2)*.29,part=new THREE.Group();part.position.set(-w*.22+Math.cos(a)*w*.23,0,Math.sin(a)*d*.43);part.rotation.y=-a;g.add(part);
      wing(part,p,w*.17,0,w*.56,d*.17,h*(.85+.07*(2-Math.abs(i-2))),false);
    }g.userData.planShape='rongyuan-fan-east-wing';
  }
}
export function createCampusDistricts(p:Palette) {
  const g=new THREE.Group();g.name='campus-districts';
  for(const b of CAMPUS_BLOCKS){
    const root=place(g,b.id,b.x,b.z,b.yaw);root.userData.district=b.district;root.position.y=fieldElevation(b);
    // Low paved base makes each block part of a continuous campus street,
    // rather than an isolated model on grass. Keep the pad inside collider margin.
    box(root,p.stone,0,.012,0,b.width+1.2,.024,b.depth+1.2);
    if(b.kind==='haiqin'){haiqin(root,p,b,wing);
    }else if(b.kind==='canteen'){canteen(root,p,b,wing);
    }else if(b.kind==='music'){music(root,p,b,wing);
    }else if(b.kind==='court'){basketball(root,p,b);
    }else if(b.kind==='tennis'){tennis(root,p,b);
    }else if(b.kind==='pool'){pool(root,p,b);
    }else if(b.kind==='sports'){sportsField(root,p,b);
    }else if(b.kind==='football'){footballPitch(root,p,b);
    }else if(b.kind==='rong-plaza'||b.kind==='rong-arc'||b.kind==='rong-fan'){rongyuanFeature(root,p,b);
    }else if(b.kind==='jinyuan'){jinTower(root,p,b);
    }else if((b.kind==='jinfood'||b.kind==='lifood')){jinFood(root,p,b);
    }else if(b.kind==='gatepost'){box(root,p.red,0,3,0,b.width,6,b.depth);box(root,p.ivory,0,6.1,0,b.width+.3,.2,b.depth+.3);
    }else if(b.kind==='infill'){wing(root,p,0,0,b.width,b.depth,b.height,true);
    }else if(b.kind==='statue')sunStatue(root,p,b);
    else if(b.kind==='gym')angledGym(root,p,b);
    else if(b.kind==='academician')academician(root,p,b);
    else if(b.kind==='tianqin')tianqin(root,p,b);
    else if(b.kind==='tongyuan')tongyuan(root,p,b);
    else if(b.kind==='hanlin'||b.kind==='hanlin-annex')hanlinPlan(root,p,b,wing);
    else dorm(root,p,b);
    batchStaticBoxes(root);
  }
  return g;
}

// Merge ordinary box details of a district by material. Existing instanced
// window meshes and multi-material folded faces are preserved.
function batchStaticBoxes(root:THREE.Group){
  const groups=new Map<THREE.Material,THREE.Mesh[]>();
  for(const child of root.children){
    if(!(child instanceof THREE.Mesh)||child instanceof THREE.InstancedMesh||!(child.geometry instanceof THREE.BoxGeometry)||Array.isArray(child.material))continue;
    const items=groups.get(child.material)??[];items.push(child);groups.set(child.material,items);
  }
  const matrix=new THREE.Matrix4(),scale=new THREE.Matrix4();
  for(const [material,items] of groups){
    if(items.length<4)continue;
    const merged=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),material,items.length);
    items.forEach((m,i)=>{
      const g=m.geometry as THREE.BoxGeometry;
      m.updateMatrix();scale.makeScale(g.parameters.width,g.parameters.height,g.parameters.depth);
      merged.setMatrixAt(i,matrix.multiplyMatrices(m.matrix,scale));
      root.remove(m);g.dispose();
    });
    merged.castShadow=merged.receiveShadow=true;merged.instanceMatrix.needsUpdate=true;
    merged.computeBoundingBox();merged.computeBoundingSphere();root.add(merged);
  }
}
