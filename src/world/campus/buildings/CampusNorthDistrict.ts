import * as THREE from 'three';
import type { CampusBlock } from '../CampusEnvironmentData';
import { box,boxes,type Box,type Palette } from './PaperBuildingKit';

// Printed court geometry: all paint is at ground level. Rectangular perimeter
// and painted arcs share an indexed line group; no hundreds of separate meshes.
function courtPaint(g:THREE.Group,p:Palette,segments:number[]){
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(segments,3));
  const line=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:0xf7efda}));
  line.name='court-painted-lines';g.add(line);
}
function pen(y:number){
  const vertices:number[]=[];
  const line=(x:number,z:number,u:number,v:number)=>vertices.push(x,y,z,u,y,v);
  const rect=(x:number,z:number,w:number,d:number)=>{line(x-w/2,z-d/2,x+w/2,z-d/2);line(x+w/2,z-d/2,x+w/2,z+d/2);line(x+w/2,z+d/2,x-w/2,z+d/2);line(x-w/2,z+d/2,x-w/2,z-d/2);};
  const arc=(x:number,z:number,rx:number,rz:number,from=0,to=Math.PI*2)=>{
    for(let i=0;i<36;i++){
      const a=from+(to-from)*i/36,b=from+(to-from)*(i+1)/36;
      line(x+rx*Math.cos(a),z+rz*Math.sin(a),x+rx*Math.cos(b),z+rz*Math.sin(b));
    }
  };return {vertices,line,rect,arc};
}
export function basketball(g:THREE.Group,p:Palette,b:CampusBlock){
  const w=b.width,d=b.depth;
  box(g,p.roof,0,.07,0,w-.3,.14,d-.3);
  box(g,p.red,0,.145,0,w*.91,.025,d*.88);
  const k=pen(.17);k.rect(0,0,w*.88,d*.84);k.line(0,-d*.42,0,d*.42);k.arc(0,0,d*.115,d*.115);
  for(const s of [-1,1]){
    k.rect(s*w*.32,0,w*.24,d*.33);
    k.arc(s*w*.20,0,d*.19,d*.19,s<0?-Math.PI/2:Math.PI/2,s<0?Math.PI/2:Math.PI*1.5);
    box(g,p.ivory,s*w*.445,1.5,0,.15,3,.15);
    box(g,p.white,s*w*.40,3.0,0,.15,1.0,1.65);
    const hoop=new THREE.Mesh(new THREE.TorusGeometry(.24,.045,5,16),p.orange);
    hoop.rotation.x=Math.PI/2;hoop.position.set(s*w*.375,2.8,0);g.add(hoop);
  }
  courtPaint(g,p,k.vertices);g.userData.planShape='basketball-court';
}
export function sportsField(g:THREE.Group,p:Palette,b:CampusBlock){
  const w=b.width,d=b.depth;
  function oval(rx:number,half:number,y:number,mat:THREE.Material){
    const s=new THREE.Shape();
    s.moveTo(-rx,-half);s.absarc(0,-half,rx,Math.PI,0,false);
    s.lineTo(rx,half);s.absarc(0,half,rx,0,Math.PI,false);s.closePath();
    const m=new THREE.Mesh(new THREE.ShapeGeometry(s,40),mat);
    m.rotation.x=-Math.PI/2;m.position.y=y;g.add(m);
  }
  // Oval track around a central football pitch, north/south orientation.
  const rx=w*.46,half=Math.max(1,d*.44-rx);
  oval(rx,half,.08,p.red);
  oval(rx*.73,half,.10,p.roof);
  box(g,p.roof,0,.105,0,w*.62,.025,d*.53);
  const k=pen(.14);
  for(let i=0;i<5;i++){
    const r=rx*(.77+i*.052);
    k.line(-r,-half,-r,half);k.line(r,-half,r,half);
    k.arc(0,-half,r,r,Math.PI,Math.PI*2);k.arc(0,half,r,r,0,Math.PI);
  }
  k.rect(0,0,w*.59,d*.50);k.line(-w*.295,0,w*.295,0);k.arc(0,0,w*.08,w*.08);
  for(const s of [-1,1]){
    k.rect(0,s*d*.208,w*.31,d*.084);
    k.rect(0,s*d*.235,w*.13,d*.03);
    const goal:Box[]=[[-w*.067,1.15,s*d*.255,.15,2.3,.15],[w*.067,1.15,s*d*.255,.15,2.3,.15],[0,2.3,s*d*.255,w*.134,.15,.15]];
    boxes(g,p.white,goal);
  }
  courtPaint(g,p,k.vertices);g.userData.planShape='running-track-and-pitch';
}
export function jinTower(g:THREE.Group,p:Palette,b:CampusBlock){
  const w=b.width,d=b.depth,h=b.height,rows=21,cols=9;
  box(g,p.ivory,0,1.8,0,w,3.6,d);
  box(g,p.red,0,(h+3.6)/2,0,w-.7,h-3.6,d-.7);
  const recess:Box[]=[],rails:Box[]=[],frames:Box[]=[];
  for(const side of [-1,1])for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
    const x=(j-(cols-1)/2)*w*.88/cols,y=4.3+(i+.5)*(h-6)/rows;
    recess.push([x,y,side*(d/2-.18),w*.059,1.95,.45]);
    rails.push([x,y-.67,side*(d/2+.28),w*.07,.55,.20]);
    frames.push([x,y-1.02,side*(d/2+.25),w*.082,.18,.63]);
  }
  boxes(g,p.glass,recess);boxes(g,p.white,rails);boxes(g,p.edge,frames);
  for(const side of [-1,1]){
    box(g,p.ivory,side*(w/2-.45),h/2,0,.65,h,d);
    box(g,p.white,0,h+.12,side*d*.22,w+.4,.24,d*.55);
  }
  box(g,p.edge,0,h+.35,0,w+.6,.28,d+.6);
  box(g,p.ivory,0,h+.58,0,w*.98,.28,d*.98);
  box(g,p.stone,0,h+1.3,0,w*.30,1.35,d*.28);
  g.userData.planShape='high-rise-red-brick';
}
export function jinFood(g:THREE.Group,p:Palette,b:CampusBlock){
  const w=b.width,d=b.depth;
  const floors=[6,5.2,5.2];let y=0;
  const glass:Box[]=[],pil:Box[]=[];
  for(const h of floors){
    box(g,p.red,0,y+h/2,0,w-.65,h,d-.65);
    box(g,p.ivory,0,y+h-.12,0,w,.32,d);
    for(const side of [-1,1])for(let i=0;i<10;i++){
      const x=(i-4.5)*w*.88/10;
      glass.push([x,y+h*.48,side*(d/2-.12),w*.068,h*.64,.45]);
      pil.push([x+w*.041,y+h*.5,side*d/2,.35,h*.9,.55]);
    }y+=h;
  }
  boxes(g,p.glass,glass);boxes(g,p.white,pil);
  box(g,p.roof,0,y+.22,0,w+.4,.44,d+.4);
  box(g,p.ivory,0,3.1,d*.48,w*.34,6.2,.65);
  box(g,p.glass,0,2.55,d*.50,w*.30,4.8,.5);
  g.userData.planShape='three-storey-canteen';
}

export function tennis(g:THREE.Group,p:Palette,b:CampusBlock){
  const w=b.width,d=b.depth;
  box(g,p.stone,0,.05,0,w,.1,d);
  const k=pen(.17),nets:Box[]=[];
  // The image shows a rectangular court bank; four courts are representative.
  for(const x of [-w*.235,w*.235])for(const z of [-d*.235,d*.235]){
    const cw=w*.435,cd=d*.435;
    box(g,p.roof,x,.12,z,cw,.06,cd);
    k.rect(x,z,cw*.84,cd*.90);k.line(x-cw*.42,z,x+cw*.42,z);
    k.line(x,z-cd*.45,x,z+cd*.45);
    for(const s of [-1,1]){
      k.line(x+s*cw*.31,z-cd*.45,x+s*cw*.31,z+cd*.45);
      k.line(x-cw*.31,z+s*cd*.23,x+cw*.31,z+s*cd*.23);
      nets.push([x+s*cw*.445,.55,z,.12,1.1,.12]);
    }
    nets.push([x,.58,z,cw*.89,.80,.06]);
  }
  boxes(g,p.shadow,nets);courtPaint(g,p,k.vertices);g.userData.planShape='tennis-court-bank';
}
export function pool(g:THREE.Group,p:Palette,b:CampusBlock){
  const w=b.width,d=b.depth;
  box(g,p.stone,0,.06,0,w,.12,d);
  const lanes:Box[]=[];
  for(const side of [-1,1]){
    const x=side*w*.24;
    box(g,p.white,x,.15,0,w*.44,.18,d*.91);
    box(g,p.blue,x,.25,0,w*.38,.04,d*.84);
    for(let i=-2;i<=2;i++)lanes.push([x+i*w*.064,.28,0,.10,.018,d*.77]);
  }
  boxes(g,p.ivory,lanes);g.userData.planShape='two-outdoor-pools';
}
export function angledGym(g:THREE.Group,p:Palette,b:CampusBlock){
  const w=b.width,d=b.depth,h=b.height;
  // Broad irregular polygon and a taller inset roof following the aerial.
  const pts=[[-.46,-.46],[-.16,-.46],[-.16,-.37],[.45,-.37],[.40,.03],[.25,.18],[.22,.47],[-.47,.41],[-.42,.05]];
  const shape=(f:number)=>new THREE.Shape(pts.map(([x,z])=>new THREE.Vector2(x*w*f,-z*d*f)));
  const slab=(f:number,y:number,thick:number,material:THREE.Material,name:string)=>{
    const m=new THREE.Mesh(new THREE.ExtrudeGeometry(shape(f),{depth:thick,bevelEnabled:false}),[material,p.edge]);
    m.rotation.x=-Math.PI/2;m.position.y=y;m.name=name;g.add(m);return m;
  };
  slab(1,.04,1.2,p.stone,'gym-polygon-plinth');
  slab(.96,1.24,h*.65,p.ivory,'gym-irregular-body');
  slab(1,h*.65+1.24,.55,p.edge,'gym-roof-edge');
  slab(.91,h*.65+1.79,.60,p.roof,'gym-terrace-roof');
  box(g,p.ivory,0,h*.79,0,w*.63,h*.21,d*.53);
  box(g,p.roof,0,h*.91,0,w*.66,.65,d*.55);
  const glass:Box[]=[],columns:Box[]=[];
  for(let i=0;i<10;i++){
    const x=(i-4.5)*w*.065;
    glass.push([x,3.6,d*.395,w*.052,5,.4]);
    columns.push([x+w*.03,3.6,d*.41,.35,6.6,.55]);
  }
  boxes(g,p.glass,glass);boxes(g,p.white,columns);
  g.userData.planShape='irregular-gym-roof';
}

export function footballPitch(g:THREE.Group,p:Palette,b:CampusBlock){
  const w=b.width,d=b.depth;box(g,p.roof,0,.07,0,w-.2,.14,d-.2);
  const k=pen(.17);k.rect(0,0,w*.89,d*.91);k.line(-w*.445,0,w*.445,0);k.arc(0,0,w*.14,w*.14);
  for(const side of [-1,1]){
    k.rect(0,side*d*.39,w*.53,d*.13);k.rect(0,side*d*.43,w*.25,d*.05);
    boxes(g,p.white,[[-w*.12,1.1,side*d*.46,.14,2.2,.14],[w*.12,1.1,side*d*.46,.14,2.2,.14],[0,2.2,side*d*.46,w*.24,.14,.14]]);
  }
  courtPaint(g,p,k.vertices);g.userData.planShape='north-south-football-pitch';
}
