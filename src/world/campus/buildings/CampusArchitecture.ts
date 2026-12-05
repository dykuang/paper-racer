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
    g.userData.planShape='octagon-with-side-wings';
    const outer=octagon(w*.27,d*.48),inner=octagon(w*.14,d*.25);
    for(const side of [-1,1]){
      wing(g,p,side*w*.37,0,w*.23,d*.82,h*.72,true);
      wing(g,p,side*w*.23,d*.19,w*.17,d*.22,h*.58,true);
    }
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
    portico(g,p,w*.24,d*.11,h*.28,d*.39);
    return;
  }
  // Distinct roof silhouettes traced conceptually from the annotated aerial.
  // Main widths/depths already reflect each marked footprint.
  if(n===1){
    // Two elongated bars with a narrow continuous lightwell and end connectors.
    for(const side of [-1,1]){
      wing(g,p,0,side*d*.31,w*.94,d*.28,h*(side===1?.87:1),true);
      wing(g,p,side*w*.415,0,w*.11,d*.36,h*.74,true);
    }
    g.userData.planShape='elongated-lightwell';return;
  }
  // No.2: rectangular perimeter with a pair of courtyards. No.3: long
  // double courtyard with a broad raised central entrance. No.4: very large
  // deep square ring with nested inner wing, open court and inset roof.
  // No.5: smaller compact square court.
  const band=n===4?.22:n===5?.26:.24;
  for(const side of [-1,1]){
    wing(g,p,0,side*d*(.5-band/2-.018),w*.95,d*band,h*(side===1?.84:.93),true);
    wing(g,p,side*w*(.5-band/2-.018),0,w*band,d*(1-2*band-.026),h*.84,true);
  }
  box(g,p.stone,0,.13,0,w*(1-2*band),.26,d*(1-2*band));
  if(n===2||n===3){
    wing(g,p,0,0,w*(n===2?.14:.18),d*(1-2*band),h*(n===3?.92:.72),true);
    portico(g,p,w*.27,d*.10,h*.24,d*.40);
    g.userData.planShape=n===2?'rectangular-two-courts':'long-double-court';
  }else if(n===4){
    wing(g,p,w*.09,0,w*.16,d*.49,h*.70,true);
    wing(g,p,w*.18,d*.16,w*.29,d*.13,h*.66,true);
    wing(g,p,w*.18,-d*.16,w*.29,d*.13,h*.71,true);
    portico(g,p,w*.44,d*.09,h*.24,d*.40);
    g.userData.planShape='largest-nested-court';
  }else{
    portico(g,p,w*.27,d*.10,h*.23,d*.39);
    g.userData.planShape='compact-square-court';
  }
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
// White oval hall at the south tip of Yinhu. Rings are actual extruded
// curved cardstock with an open recess, not a square hall hidden by a decal.
function ellipsePoints(w:number,d:number,count=48){
  return Array.from({length:count},(_,i)=>new THREE.Vector2(Math.cos(i*Math.PI*2/count)*w/2,Math.sin(i*Math.PI*2/count)*d/2));
}
function ring(g:THREE.Group,p:Palette,w:number,d:number,iw:number,id:number,y:number,h:number,face:THREE.Material){
  const s=new THREE.Shape(ellipsePoints(w,d));
  const hole=new THREE.Path(ellipsePoints(iw,id).reverse());s.holes.push(hole);
  const m=new THREE.Mesh(new THREE.ExtrudeGeometry(s,{depth:h,bevelEnabled:false}),[face,p.edge]);
  m.rotation.x=-Math.PI/2;m.position.y=y;m.castShadow=m.receiveShadow=true;g.add(m);return m;
}
export function music(g:THREE.Group,p:Palette,b:CampusBlock,_wing:Wing){
  const w=b.width,d=b.depth,h=b.height;
  plate(g,p,ellipsePoints(w*.98,d*.98),.04,.45,p.stone);
  plate(g,p,ellipsePoints(w*.89,d*.90),.49,h*.37,p.ivory);
  ring(g,p,w*.91,d*.93,w*.73,d*.75,h*.37,.65,p.white);
  plate(g,p,ellipsePoints(w*.74,d*.77),h*.40,h*.26,p.glassLight);
  ring(g,p,w*.80,d*.84,w*.57,d*.61,h*.64,h*.13,p.white);
  plate(g,p,ellipsePoints(w*.57,d*.62),h*.66,h*.17,p.ivory);
  plate(g,p,ellipsePoints(w*.44,d*.49),h*.83,.4,p.white);
  const surround:Box[]=[];
  for(let i=0;i<28;i++){
    const a=i*Math.PI*2/28;
    surround.push([Math.cos(a)*w*.445,h*.19,Math.sin(a)*d*.445,.42,h*.35,.42]);
  }
  boxes(g,p.white,surround);
  g.userData.planShape='white-oval-concert-hall';
}
export function hanlinPlan(g:THREE.Group,p:Palette,b:CampusBlock,wing:Wing){
  const w=b.width,d=b.depth,h=b.height,n=Number(b.id.split('-').pop());
  const type=b.kind==='hanlin-annex'?'annex-'+n:['','east-linked-bars','deep-u','double-courtyard','l-court','west-long-bars'][n]??'courtyard';
  const bar=(x:number,z:number,ww:number,dd:number,hh=1)=>wing(g,p,x*w,z*d,ww*w,dd*d,h*hh,true);
  if(type==='east-linked-bars'){
    for(const side of [-1,1])bar(0,side*.30,.94,.30,side===1?.9:1);
    bar(0,0,.23,.40,.69);
  }else if(type==='deep-u'){
    bar(0,-.34,.94,.26);
    for(const s of [-1,1])bar(s*.35,.12,.25,.63,.84);
  }else if(type==='double-courtyard'||type==='annex-2'){
    for(const s of [-1,1]){bar(0,s*.34,.95,.25);bar(s*.36,0,.22,.50,.86);}
    bar(0,0,.17,.52,.70);
  }else if(type==='l-court'||type==='annex-1'){
    bar(0,-.34,.94,.26);bar(-.34,.11,.26,.65,.89);
    bar(.20,.26,.42,.28,.78);
  }else if(type==='annex-3'){
    bar(0,-.34,.94,.26);
    bar(-.34,.10,.27,.65,.87);bar(.30,.14,.28,.55,.82);
    bar(0,.33,.40,.25,.75);
  }else{
    // Three long linked teaching blocks at the western end of the photo.
    bar(0,-.29,.95,.34);
    for(const s of [-1,1])bar(s*.25,.24,.44,.32,.78);
    box(g,p.ivory,0,h*.47,.025*d,.72*w,2.6,.18*d);
  }
  g.userData.planShape=type;
}
