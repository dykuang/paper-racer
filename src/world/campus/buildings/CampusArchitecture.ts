import * as THREE from 'three';
import type { CampusBlock } from '../CampusEnvironmentData';
import { box,boxes,foldedRoof,foldedPlate, type Box,type Palette } from './PaperBuildingKit';
type Wing=(g:THREE.Group,p:Palette,x:number,z:number,w:number,d:number,h:number,red:boolean)=>void;
// Thick horizontal paper shape, cut face and exposed cardstock edge.
function plate(g:THREE.Group,p:Palette,points:THREE.Vector2[],y:number,thickness:number,face:THREE.Material){
  const s=new THREE.Shape(points);
  const m=new THREE.Mesh(new THREE.ExtrudeGeometry(s,{depth:thickness,bevelEnabled:false}),[face,p.edge]);
  m.rotation.x=-Math.PI/2;m.position.y=y;m.castShadow=m.receiveShadow=true;g.add(m);return m;
}
function octagon(rx:number,rz:number){
  return Array.from({length:8},(_,i)=>new THREE.Vector2(rx*Math.cos((i+.5)*Math.PI/4),rz*Math.sin((i+.5)*Math.PI/4)));
}
function arch(g:THREE.Group,p:Palette,x:number,y:number,z:number,w:number,h:number){
  const s=new THREE.Shape();s.moveTo(-w/2,0);s.lineTo(-w/2,h-w/2);s.absarc(0,h-w/2,w/2,Math.PI,0,true);s.lineTo(w/2,0);s.closePath();
  foldedPlate(g,s,p.shadow,p.edge,x,y,z,.22);
}
function portico(g:THREE.Group,p:Palette,w:number,d:number,h:number,z:number){
  box(g,p.ivory,0,h/2,z,w,h,d);
  box(g,p.edge,0,h+.12,z,w+.6,.24,d+.6);
  foldedRoof(g,p,0,h+.25,z,w+.9,d+.9,Math.min(2.5,d*.25));
  for(let i=0;i<5;i++)arch(g,p,(i-2)*w/5,.3,z+d/2+.18,w*.115,h*.75);
  for(let i=0;i<6;i++)box(g,p.white,(i-2.5)*w/5,h*.45,z+d/2+.25,.45,h*.9,.5);
  for(let i=0;i<4;i++)box(g,p.stone,0,.12+i*.18,z+d/2+.25+(3-i)*.30,w*.76,.24,.35);
}
export function haiqin(g:THREE.Group,p:Palette,b:CampusBlock,wing:Wing){
  const w=b.width,d=b.depth,h=b.height,n=Number(b.id.split('-').pop());
  // Haiqin 6: eight-sided closed ring around a courtyard, not a reused U block.
  if(n===6){
    g.userData.planShape='octagon';
    const outer=octagon(w*.49,d*.49),inner=octagon(w*.26,d*.26);
    plate(g,p,outer,0,.45,p.stone);
    for(let i=0;i<8;i++){
      const a=outer[i]!,b=outer[(i+1)%8]!,c=inner[i]!,e=inner[(i+1)%8]!;
      const wall=plate(g,p,[a,b,e,c],.45,h-2.2,p.red);
      wall.name='octagonal-wing-'+(i+1);
      plate(g,p,[a,b,e,c],h-1.75,.35,p.white);
      plate(g,p,[a.clone().multiplyScalar(1.015),b.clone().multiplyScalar(1.015),e.clone().multiplyScalar(.97),c.clone().multiplyScalar(.97)],h-1.4,.7,p.roof);
      // Facing the exterior edge. Local Z is reflected by rotation of horizontal shape.
      const dx=b.x-a.x,dz=-(b.y-a.y),length=Math.hypot(dx,dz);
      const row=new THREE.Group();row.position.set((a.x+b.x)/2,0,-(a.y+b.y)/2);row.rotation.y=Math.atan2(-dz,dx);g.add(row);
      const panels:Box[]=[];
      for(let k=0;k<Math.floor(length/3);k++)for(let y=3;y<h-3;y+=3.4)
        panels.push([-length/2+(k+.5)*3,y,0,1.45,2.05,.5]);
      boxes(row,p.glass,panels);
    }
    portico(g,p,w*.33,d*.13,h*.28,d*.39);
    return;
  }
  // Individually varied enclosed courtyard wings, red upper walls over a pale
  // arcaded plinth. No. 4 has an extra transverse wing and tallest central mass.
  const main=h*(n===4?.91:.82),sideH=h*(n===2?.80:.70);
  const z0=-d*.33,span=d*.63;
  wing(g,p,0,z0,w*.94,d*.29,main,true);
  wing(g,p,0,d*.34,w*.94,d*.27,h*.73,true);
  for(const side of [-1,1])wing(g,p,side*w*.36,0,w*.25,span,sideH+(side===1?2:0),true);
  const base:Box[]=[];
  for(const side of [-1,1]){
    base.push([0,1.65,side*d*.445,w*.95,3.3,.35]);
    base.push([side*w*.485,1.65,0,.35,3.3,d*.68]);
  }
  boxes(g,p.ivory,base);
  box(g,p.stone,0,.13,0,w*.45,.26,d*.39);
  portico(g,p,w*(n===4?.56:.41),d*.15,h*.26,d*.405);
  if(n===4){
    wing(g,p,0,0,w*.18,d*.41,h*.66,true);
    box(g,p.white,0,h*.94,z0,w*.26,.35,d*.24);
    foldedRoof(g,p,0,h*.95,z0,w*.27,d*.25,2.2);
    g.userData.planShape='largest-double-court';
  } else g.userData.planShape='courtyard-'+n;
}
export function canteen(g:THREE.Group,p:Palette,b:CampusBlock,wing:Wing){
  // A five-floor curved red-brick canteen, pale podium and green stepped roofs.
  // Polygonal die-cut fan creates a genuinely curved facade instead of a box.
  const w=b.width,d=b.depth,h=b.height;
  const shape=(f:number)=>Array.from({length:25},(_,i)=>{
    const a=Math.PI*i/24;return new THREE.Vector2(Math.cos(a)*w*.47*f,Math.sin(a)*d*.55*f-d*.15);
  }).concat([new THREE.Vector2(-w*.47*f,-d*.40),new THREE.Vector2(w*.47*f,-d*.40)]);
  // The front arc of the plate is on the south-facing local -Z after rotation.
  plate(g,p,shape(1),.05,3.6,p.ivory);
  plate(g,p,shape(.97),3.65,h*.64,p.red);
  plate(g,p,shape(1.02),3.65+h*.64,.45,p.edge);
  plate(g,p,shape(1.01),4.1+h*.64,.6,p.roof);
  plate(g,p,shape(.77),4.7+h*.64,2.3,p.glass);
  plate(g,p,shape(.82),7+h*.64,.42,p.roof);
  for(let i=0;i<20;i++){
    const a=Math.PI*(i+.5)/20;
    const x=Math.cos(a)*w*.47,z=-(Math.sin(a)*d*.55-d*.15);
    const m=box(g,p.white,x,1.65,z,.48,3.1,.5);m.rotation.y=-a;
    const q=box(g,p.glass,x*.96,h*.45,z*.98,1.75,h*.52,.45);q.rotation.y=Math.PI/2-a;
  }
  wing(g,p,0,d*.27,w*.78,d*.28,h*.60,true);
  g.userData.planShape='curved-five-storey';
}
export function music(g:THREE.Group,p:Palette,b:CampusBlock,wing:Wing){
  const w=b.width,d=b.depth,h=b.height;
  // Schematic concert hall: tall auditorium volume, low glazed foyer,
  // layered roof and ceremonial stairs; exact external elevation unverified.
  box(g,p.red,0,h*.44,-d*.10,w*.84,h*.88,d*.74);
  box(g,p.ivory,0,2.1,d*.36,w*.94,4.2,d*.20);
  box(g,p.glass,0,h*.27,d*.37,w*.76,h*.42,d*.13);
  box(g,p.white,0,h*.52,d*.35,w*.94,.42,d*.26);
  for(let i=0;i<10;i++)box(g,p.ivory,(i-4.5)*w*.082,h*.28,d*.44,.6,h*.48,.6);
  foldedRoof(g,p,0,h*.88,-d*.10,w*.88,d*.78,h*.11);
  for(let i=0;i<5;i++)box(g,p.stone,0,.12+i*.18,d*.46-i*.30,w*.78,.24,.40);
  for(const side of [-1,1])wing(g,p,side*w*.43,-d*.08,w*.12,d*.55,h*.52,true);
  g.userData.planShape='auditorium';
}
