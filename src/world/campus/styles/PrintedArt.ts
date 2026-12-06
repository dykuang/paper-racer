import {LAKE_BRIDGE,DRAGON_BOATS} from '../CampusLakeFeatures';
import {SEASON_PALETTES,type Season} from '../CampusConditions';
import {GARDEN_DETAILS} from '../CampusLandscape';
import * as THREE from 'three';
import {TOUR_BOUNDS,TOUR_ROADS,TOUR_ROAD_WIDTH,ROUNDABOUT} from '../CampusTourData';
import {CAMPUS_BLOCKS,CAMPUS_TREES,HILLS,LAKES,OPEN_SPACES,YIN_PARK,BASKETBALL_TERRACE,shoreLine} from '../CampusEnvironmentData';
import type {PiecePlan} from './StorybookPlan';
import {STREET_PROPS} from '../CampusStreetScenery';
import {LANDMARKS,BOOK_WING_WIDTH,BOOK_WING_DEPTH,TEACH_LENGTH,TEACH_DEPTH,GATE_SPAN} from '../CampusLandmarkData';
export const INK='#594329';
export const ATLAS_GRID=5;
export const ART_KINDS=['wall','red','blue','roof','tree','hill','arch','pier','sport','tower','book','teaching','hedge','lamp','statue','bench','grass','flower','statue-side'] as const;
export type ArtKind=typeof ART_KINDS[number];
function surface(w:number,h=w){const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');if(!g)throw new Error('Canvas unavailable');return {c,g};}
function texture(c:HTMLCanvasElement){const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;}
function rng(seed:number){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
function paper(g:CanvasRenderingContext2D,w:number,h:number,color:string,seed:number){
  g.fillStyle=color;g.fillRect(0,0,w,h);const r=rng(seed);
  for(let i=0;i<w*h/55;i++){g.fillStyle=i%2?'rgba(80,50,25,.065)':'rgba(255,255,230,.15)';g.fillRect(r()*w,r()*h,1+r()*3,.5+r());}
}
function line(g:CanvasRenderingContext2D,x:number,y:number,x2:number,y2:number){g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.stroke();}
export function cardAtlas(res:number,season:Season='summer'){
  const palette=SEASON_PALETTES[season];
  const {c,g}=surface(res*ATLAS_GRID,res*ATLAS_GRID);
  ART_KINDS.forEach((kind,i)=>{
    g.save();g.translate(i%ATLAS_GRID*res,Math.floor(i/ATLAS_GRID)*res);g.scale(res/256,res/256);
    const green=kind==='tree'||kind==='hill'||kind==='hedge'||kind==='grass'||kind==='flower',roof=kind==='roof',sport=kind==='sport';
    const base=green?palette.tree:roof?'#324f76':kind==='red'||kind==='tower'?'#b54b36':kind==='blue'||kind==='book'||kind==='teaching'?'#68899a':sport?'#a8b77c':'#f5e5bb';
    paper(g,256,256,base,13+i);g.strokeStyle=INK;g.lineWidth=4;
    if(kind==='arch'){
      g.fillStyle='#324f76';g.fillRect(0,0,256,256);
      for(let i=0;i<8;i++){g.strokeStyle=i%2?'#f5e5bb':'#d8ae50';g.lineWidth=3;g.strokeRect(8+i*15,8+i*5,240-i*30,240-i*10);}
    }else if(kind==='book'||kind==='tower'||kind==='teaching'){
      const rows=kind==='book'?13:kind==='tower'?21:4,cols=kind==='book'?10:kind==='tower'?9:7;
      const dx=232/cols,dy=228/rows;
      g.fillStyle=kind==='tower'?'#ad5944':'#f1e0b8';g.fillRect(0,0,256,256);
      for(let row=0;row<rows;row++){
        const y=8+row*dy;
        for(let col=0;col<cols;col++){
          const x=12+col*dx;
          g.fillStyle=(row+col)%4===0?'#9ab6b6':'#324f76';g.fillRect(x+dx*.14,y+dy*.13,dx*.72,dy*.62);
          g.strokeStyle='#594329';g.lineWidth=.9;g.strokeRect(x+dx*.14,y+dy*.13,dx*.72,dy*.62);
          g.strokeStyle='#e9d6ad';line(g,x+dx*.50,y+dy*.13,x+dx*.50,y+dy*.75);
          if(kind==='tower'){g.fillStyle='#d9bd95';g.fillRect(x+dx*.08,y+dy*.74,dx*.84,dy*.16);}
        }
        g.fillStyle=kind==='tower'?'#d9b28b':'#f9ebca';g.fillRect(0,y+dy*.86,256,dy*.10);
      }
      if(kind==='teaching'){g.strokeStyle='#b54b36';g.lineWidth=3;line(g,0,244,256,244);}
      g.fillStyle='#f4e3be';g.fillRect(0,0,256,5);
    }else if(kind==='lamp'){
      g.fillStyle='#6b5840';g.fillRect(0,0,256,256);g.fillStyle='#b89a67';g.fillRect(107,32,14,224);g.fillRect(124,32,112,9);
      g.fillStyle='#f5d784';g.fillRect(196,36,44,35);g.strokeStyle=INK;g.strokeRect(196,36,44,35);
    }else if(kind==='bench'){
      g.fillStyle='#a46b40';g.fillRect(0,0,256,256);
      for(let y=24;y<256;y+=31){g.strokeStyle='#604028';g.lineWidth=4;line(g,0,y,256,y);g.strokeStyle='#e0b276';g.lineWidth=2;line(g,0,y+5,256,y+5);}
    }else if(kind==='grass'||kind==='flower'){
      g.fillStyle=palette.leaf;g.fillRect(0,0,256,256);
      for(let i=0;i<13;i++){g.strokeStyle=i%2?'#a7bd71':'#42683d';g.lineWidth=3;line(g,128+(i-6)*17,256,128+(i-6)*21,28+(i%4)*37);}
      if(kind==='flower')for(let i=0;i<6;i++){const x=22+i*42,y=35+(i%3)*34;
        for(let j=0;j<5;j++){const a=j*Math.PI*2/5;g.fillStyle=['#f7d38a','#edb6a1','#f1e6ba'][i%3]!;g.beginPath();g.arc(x+10*Math.cos(a),y+10*Math.sin(a),9,0,Math.PI*2);g.fill();}
        g.fillStyle='#b98543';g.beginPath();g.arc(x,y,6,0,Math.PI*2);g.fill();
      }
    }else if(kind==='statue'||kind==='statue-side'){
      g.fillStyle='#65736a';g.fillRect(0,0,256,256);g.fillStyle='#8c9989';
      // Face is printed inside the upper silhouette; lapels, cuffs, buttons
      // and trouser creases continue onto the lower card.
      g.beginPath();g.ellipse(125,24,19,24,0,0,Math.PI*2);g.fill();
      g.fillStyle='#3f5048';g.beginPath();g.ellipse(125,7,19,9,0,Math.PI,Math.PI*2);g.fill();
      g.strokeStyle='#3d4f46';g.lineWidth=3;
      if(kind==='statue'){for(const x of [117,133]){line(g,x-5,20,x+5,20);line(g,x-5,25,x+3,25);}
        line(g,125,26,122,34);line(g,116,38,125,35);line(g,125,35,134,38);line(g,119,42,131,42);
      }else{line(g,125,19,139,25);line(g,139,25,132,33);line(g,132,33,137,39);}
      g.strokeStyle='#acb4a1';g.lineWidth=4;line(g,110,52,125,82);line(g,140,52,125,82);line(g,125,82,125,164);
      for(let y=91;y<161;y+=14){g.fillStyle='#d5c9a3';g.beginPath();g.arc(125,y,2.7,0,Math.PI*2);g.fill();}
      g.strokeStyle='#394b43';g.lineWidth=3;line(g,85,122,111,123);line(g,140,123,164,122);line(g,105,171,100,249);line(g,151,171,156,249);
    }else if(kind==='pier'){
      g.fillStyle='#dac291';g.fillRect(0,0,256,256);g.strokeStyle='#947555';g.lineWidth=2;
      for(let y=24;y<256;y+=32)line(g,0,y,256,y);
      g.fillStyle='#f5e5bb';g.fillRect(5,0,12,256);g.fillRect(239,0,12,256);
    }else if(green){
      if(kind==='tree'){g.fillStyle='#795137';g.fillRect(111,166,34,90);g.strokeStyle='#b6b96d';g.lineWidth=3;line(g,128,228,128,25);}
      const r=rng(42+i);
      for(let k=0;k<68;k++){
        const x=12+r()*232,y=12+r()*(kind==='hill'||kind==='hedge'?232:166);g.fillStyle=[palette.leaf,'#ced38b',palette.tree,palette.accent,'#b54b36'][k%5];
        g.beginPath();g.ellipse(x,y,8+r()*8,3+r()*4,r()*3,0,Math.PI*2);g.fill();g.strokeStyle='#294f35';g.lineWidth=1;g.stroke();
        if(kind==='hedge'&&k%3===0){for(let f=0;f<5;f++){const a=f*2*Math.PI/5;g.fillStyle='#f5e5bb';g.beginPath();g.arc(x+4*Math.cos(a),y+4*Math.sin(a),3.3,0,Math.PI*2);g.fill();}g.fillStyle='#d8ae50';g.beginPath();g.arc(x,y,2.7,0,Math.PI*2);g.fill();}
        else if(k%7===0){g.fillStyle='#f4df9e';g.beginPath();g.arc(x+2,y,3.5,0,Math.PI*2);g.fill();}
      }
      if(kind==='hill'){g.strokeStyle='#d2d39c';for(let k=0;k<7;k++){g.beginPath();g.ellipse(128,244,25+k*18,12+k*19,0,Math.PI,2*Math.PI);g.stroke();}}
    }else if(roof){
      for(let y=12;y<256;y+=26){g.strokeStyle='#d5b88b';g.lineWidth=3;line(g,0,y,256,y);for(let x=(y%2)*16;x<256;x+=32){g.strokeStyle='#1e3858';line(g,x,y,x,y+26);}}
    }else if(sport){
      g.strokeStyle='#f5e5bb';g.lineWidth=4;g.strokeRect(12,12,232,232);line(g,128,12,128,244);g.beginPath();g.arc(128,128,38,0,Math.PI*2);g.stroke();
    }else{
      g.fillStyle='#dac291';g.fillRect(0,218,256,38);g.fillStyle='#f6e8c7';g.fillRect(0,10,256,14);g.fillRect(0,205,256,12);
      g.strokeStyle='#9d7954';g.lineWidth=1.5;
      for(let y=30;y<215;y+=20){line(g,0,y,256,y);for(let x=(y%40===10?12:0);x<256;x+=28)line(g,x,y,x,y+20);}
      for(let y=39;y<190;y+=50)for(let x=16;x<240;x+=56){
        g.fillStyle='#f9edce';g.fillRect(x-3,y-4,40,42);g.fillStyle='#324f76';g.fillRect(x,y,34,34);
        g.strokeStyle=INK;g.lineWidth=2;g.strokeRect(x,y,34,34);g.strokeStyle='#d2c29d';line(g,x+17,y,x+17,y+34);line(g,x,y+17,x+34,y+17);
        g.fillStyle='#a87049';g.fillRect(x-4,y+35,42,4);
      }
      g.fillStyle='#754e36';g.fillRect(108,207,40,49);g.strokeStyle='#f5e5bb';g.lineWidth=3;g.strokeRect(110,209,36,47);
    }
    g.strokeStyle=INK;g.lineWidth=5;g.strokeRect(3,3,250,250);g.strokeStyle='#f5e5bb';g.lineWidth=2;g.strokeRect(7,7,242,242);
    g.restore();
  });
  return texture(c);
}
type Foot={x:number;z:number;width:number;depth:number;yaw:number};
export function printedMap(res:number,colored:boolean,plans:readonly PiecePlan[]=[],season:Season='summer'){
  const palette=SEASON_PALETTES[season];
  const {c,g}=surface(res,Math.max(256,Math.round(res*TOUR_BOUNDS.depth/TOUR_BOUNDS.width)));
  const b=TOUR_BOUNDS;paper(g,c.width,c.height,colored?palette.ground:'#efe4cb',91);
  g.scale(c.width/b.width,c.height/b.depth);g.translate(-b.x+b.width/2,-b.z+b.depth/2);
  g.lineJoin='round';g.lineCap='round';g.strokeStyle='#ad9873';g.lineWidth=.65;
  for(let x=b.x-b.width/2;x<b.x+b.width/2;x+=48)line(g,x,b.z-b.depth/2,x+8,b.z+b.depth/2);
  for(let z=b.z-b.depth/2;z<b.z+b.depth/2;z+=48)line(g,b.x-b.width/2,z,b.x+b.width/2,z+5);
  const patch=(p:{x:number;z:number;rx:number;rz:number;outline?:readonly [number,number][]},fill:string)=>{
    g.beginPath();if(p.outline?.length){p.outline.forEach(([x,z],i)=>i?g.lineTo(x,z):g.moveTo(x,z));g.closePath();}else g.ellipse(p.x,p.z,p.rx,p.rz,0,0,Math.PI*2);
    g.fillStyle=fill;g.fill();g.strokeStyle='#967c58';g.lineWidth=1.1;g.stroke();
  };
  g.beginPath();g.moveTo(b.x+b.width/2,b.z-b.depth/2);for(let z=b.z-b.depth/2;z<=b.z+b.depth/2;z+=5)g.lineTo(shoreLine(z),z);g.lineTo(b.x+b.width/2,b.z+b.depth/2);g.closePath();g.fillStyle=colored?'#86aaa7':'#ddd9c4';g.fill();g.strokeStyle='#8d8d73';g.stroke();
  for(const p of LAKES){patch(p,colored?'#6b9da0':'#d9ddcd');g.save();g.beginPath();if(p.outline?.length){p.outline.forEach(([x,z],i)=>i?g.lineTo(x,z):g.moveTo(x,z));g.closePath();}else g.ellipse(p.x,p.z,p.rx,p.rz,0,0,Math.PI*2);g.clip();if(colored){for(const [f,fill] of [[.96,'#a8c0ac'],[.88,'#7ca7a4'],[.76,'#6b9da0']] as const){patch({...p,rx:p.rx*f,rz:p.rz*f,outline:p.outline?.map(([x,z])=>[p.x+(x-p.x)*f,p.z+(z-p.z)*f])},fill);}}g.strokeStyle=colored?'#b8d0bd':'#b9b9a1';g.lineWidth=.7;for(let z=p.z-p.rz;z<p.z+p.rz;z+=6)for(let x=p.x-p.rx;x<p.x+p.rx;x+=12){g.beginPath();g.moveTo(x,z);g.quadraticCurveTo(x+4,z-1,x+8,z);g.stroke();}g.restore();}
  for(const p of OPEN_SPACES)patch(p,colored?palette.lawn:'#e2e3c6');
  patch(BASKETBALL_TERRACE,colored?'#9caa85':'#d8d8bd');
  g.strokeStyle=colored?'#e2cfaa':'#b3a183';g.lineWidth=2.8;line(g,YIN_PARK.x-YIN_PARK.rx*.82,YIN_PARK.z,YIN_PARK.x+YIN_PARK.rx*.82,YIN_PARK.z);line(g,YIN_PARK.x,YIN_PARK.z-YIN_PARK.rz*.9,YIN_PARK.x,YIN_PARK.z+YIN_PARK.rz*.9);
  for(const p of HILLS)for(let k=1;k>=.18;k-=.18)patch({...p,outline:undefined,rx:p.rx*k,rz:p.rz*k},colored?palette.hill:'#e0d8b8');
  const footprint=(f:Foot)=>{g.save();g.translate(f.x,f.z);g.rotate(-f.yaw);g.fillStyle=colored?'#c79f73':'#e4d7bd';g.fillRect(-f.width/2,-f.depth/2,f.width,f.depth);g.strokeStyle=INK;g.lineWidth=.8;g.strokeRect(-f.width/2,-f.depth/2,f.width,f.depth);g.lineWidth=.4;for(let x=-f.width/2+4;x<f.width/2;x+=8)line(g,x,-f.depth/2,x,f.depth/2);g.restore();};
  for(const f of CAMPUS_BLOCKS){
    if(!plans.length||['sports','tennis','court','pool','football','rong-plaza'].includes(f.kind))footprint(f);
    if(['sports','tennis','court','pool','football','rong-plaza'].includes(f.kind)){
      g.save();g.translate(f.x,f.z);g.rotate(-f.yaw);const w=f.width,d=f.depth;
      g.fillStyle=colored?(f.kind==='pool'?'#6b9da0':'#93a86d'):'#d8d8bd';g.fillRect(-w*.46,-d*.46,w*.92,d*.92);
      g.strokeStyle=colored?'#f5e5bb':'#96886c';g.lineWidth=.8;
      if(f.kind==='rong-plaza'){
        for(let i=0;i<4;i++){g.beginPath();g.arc(0,0,Math.min(w,d)*(.48-i*.1),0,Math.PI*2);g.fillStyle=colored?(i%2?'#eddfc2':'#c9b18d'):'#ded7be';g.fill();g.stroke();}
        g.restore();continue;
      }else if(f.kind==='football'){
        g.strokeRect(-w*.445,-d*.455,w*.89,d*.91);line(g,-w*.445,0,w*.445,0);
        for(const s of [-1,1])g.strokeRect(-w*.265,s*d*.39-d*.065,w*.53,d*.13);
      }else if(f.kind==='sports'){
        for(let k=0;k<5;k++){g.beginPath();g.ellipse(0,0,w*(.30+k*.028),d*(.35+k*.023),0,0,Math.PI*2);g.stroke();}
        g.strokeRect(-w*.24,-d*.30,w*.48,d*.60);line(g,-w*.24,0,w*.24,0);
      }else if(f.kind==='pool'){
        for(let k=-3;k<=3;k++)line(g,w*k*.11,-d*.40,w*k*.11,d*.40);
      }else if(f.kind==='tennis'){
        for(const x of [-w*.235,w*.235])for(const z of [-d*.235,d*.235]){g.strokeRect(x-w*.20,z-d*.20,w*.40,d*.40);line(g,x-w*.20,z,x+w*.20,z);}
      }else{g.strokeRect(-w*.40,-d*.40,w*.80,d*.80);line(g,0,-d*.40,0,d*.40);}
      g.beginPath();g.arc(0,0,Math.min(w,d)*.1,0,Math.PI*2);g.stroke();g.restore();
    }
  }
  if(!plans.length)for(const l of LANDMARKS)footprint({...l,width:l.id==='teaching'?TEACH_LENGTH:l.id==='rainbow'?GATE_SPAN:BOOK_WING_WIDTH,depth:l.id==='teaching'?TEACH_DEPTH:l.id==='rainbow'?5:BOOK_WING_DEPTH});
  for(const p of plans){
    if(p.id==='rainbow-arch'||p.id==='north-gate-header'){footprint({x:p.x,z:p.z,width:p.w,depth:Math.max(1,p.d),yaw:p.yaw});continue;}
    if(p.kind!=='box'&&p.kind!=='polygon')continue;
    if(p.id.startsWith('teaching-pier-'))continue;
    if(p.kind==='box'){footprint({x:p.x,z:p.z,width:p.w,depth:p.d,yaw:p.yaw});continue;}
    if(!p.points)continue;
    g.save();g.translate(p.x,p.z);g.rotate(-p.yaw);
    g.beginPath();p.points.forEach(([x,z],i)=>i?g.lineTo(x*p.w,z*p.d):g.moveTo(x*p.w,z*p.d));g.closePath();
    g.fillStyle=colored?'#c79f73':'#e4d7bd';g.fill();g.strokeStyle=INK;g.lineWidth=.8;g.stroke();g.restore();
  }
  for(const p of GARDEN_DETAILS){
    g.strokeStyle=colored?'#638446':'#a39e7e';g.lineWidth=.45;
    if(p.kind==='flower'){g.fillStyle=colored?'#b3a16a':'#e1d5b7';g.beginPath();g.ellipse(p.x,p.z,p.w/2,p.w*.28,0,0,Math.PI*2);g.fill();g.stroke();}
    for(let j=-1;j<=1;j++)line(g,p.x+j*p.w*.18,p.z+.25,p.x+j*p.w*.35,p.z-.65);
  }
  for(const t of CAMPUS_TREES){g.beginPath();g.arc(t.x,t.z,t.size*.3,0,Math.PI*2);g.fillStyle=colored?palette.tree:'#d8d6b6';g.fill();g.strokeStyle='#79754d';g.lineWidth=.55;g.stroke();line(g,t.x-t.size*.18,t.z,t.x+t.size*.18,t.z);}
  for(const p of STREET_PROPS){g.save();g.translate(p.x,p.z);g.rotate(-p.yaw);g.strokeStyle='#97815b';g.lineWidth=.55;g.strokeRect(-1.1,-.5,2.2,1);g.restore();}
  function roads(color:string,width:number){g.strokeStyle=color;g.lineWidth=width;for(const road of TOUR_ROADS){g.beginPath();road.forEach(([x,z],i)=>i?g.lineTo(x,z):g.moveTo(x,z));g.stroke();}}
  roads('#a68d65',TOUR_ROAD_WIDTH+1.5);roads(colored?'#f0dfad':'#f6edda',TOUR_ROAD_WIDTH);
  g.setLineDash([4,5]);roads('#b3a183',.5);g.setLineDash([]);
  g.strokeStyle=colored?'#b59b76':'#b3a183';g.lineWidth=LAKE_BRIDGE.width;line(g,LAKE_BRIDGE.westX,LAKE_BRIDGE.z,LAKE_BRIDGE.eastX,LAKE_BRIDGE.z);
  g.strokeStyle=colored?'#f5e7c4':'#e9dfc7';g.lineWidth=.5;for(const side of [-1,1])line(g,LAKE_BRIDGE.westX,LAKE_BRIDGE.z+side*2.2,LAKE_BRIDGE.eastX,LAKE_BRIDGE.z+side*2.2);
  for(const p of DRAGON_BOATS){g.save();g.translate(p.x,p.z);g.rotate(-p.yaw);g.fillStyle=colored?'#a56c4c':'#b3a183';g.beginPath();g.moveTo(-8,0);g.quadraticCurveTo(0,-2,8,0);g.quadraticCurveTo(0,2,-8,0);g.fill();g.restore();}
  g.beginPath();g.arc(ROUNDABOUT.x,ROUNDABOUT.z,ROUNDABOUT.island,0,Math.PI*2);g.fillStyle=colored?'#a9bc72':'#dedfc3';g.fill();g.strokeStyle='#9b865d';g.lineWidth=.8;g.stroke();
  return texture(c);
}

/** Small shared original prints for the non-colliding campus life batches. */
export function actorPrint(kind:'shirt'|'face'|'vehicle'|'wheel'){
  const {c,g}=surface(128);paper(g,128,128,'#fff8e6',kind.length+11);
  g.strokeStyle='#594329';g.fillStyle='#594329';g.lineWidth=3;
  if(kind==='shirt'){
    g.beginPath();g.moveTo(34,0);g.lineTo(64,35);g.lineTo(94,0);g.stroke();
    g.strokeRect(78,50,25,29);line(g,5,105,123,105);line(g,5,112,123,112);
    for(let i=0;i<4;i++){g.beginPath();g.arc(64,43+i*17,2.8,0,Math.PI*2);g.fill();}
  }else if(kind==='face'){
    for(const x of [45,83]){g.beginPath();g.arc(x,50,4,0,Math.PI*2);g.fill();}
    g.strokeStyle='#a76a51';g.beginPath();g.arc(64,68,12,.25,Math.PI-.25);g.stroke();
    g.fillStyle='#d99c80';for(const x of [31,97]){g.beginPath();g.ellipse(x,67,7,4,0,0,Math.PI*2);g.fill();}
  }else if(kind==='vehicle'){
    g.fillStyle='#e7dbbc';g.fillRect(3,8,122,15);g.fillRect(3,103,122,17);
    g.strokeRect(12,29,104,67);g.strokeRect(18,35,92,55);
    for(const x of [24,103]){g.beginPath();g.arc(x,64,8,0,Math.PI*2);g.stroke();}
    g.beginPath();g.moveTo(35,64);g.quadraticCurveTo(64,31,93,64);g.quadraticCurveTo(64,97,35,64);g.stroke();
  }else{
    g.fillStyle='#65513d';g.fillRect(0,0,128,128);
    g.strokeStyle='#efdbb6';g.lineWidth=4;g.beginPath();g.arc(64,64,42,0,Math.PI*2);g.stroke();
    for(let i=0;i<8;i++){const a=i*Math.PI/4;line(g,64,64,64+42*Math.cos(a),64+42*Math.sin(a));}
  }
  return texture(c);
}
