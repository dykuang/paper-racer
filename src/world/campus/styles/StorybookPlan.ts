import {campusGroundHeight} from '../CampusGround';
import {GARDEN_DETAILS} from '../CampusLandscape';
import {CAMPUS_BLOCKS,CAMPUS_TREES,HILLS,fieldElevation,type CampusBlock} from '../CampusEnvironmentData';
import {LANDMARKS,BOOK_WING_WIDTH,BOOK_WING_DEPTH,BOOK_CONNECTOR,TEACH_LENGTH,TEACH_DEPTH,TEACH_CLEAR_HEIGHT,TEACH_PIERS,GATE_SPAN,GATE_RISE,localPoint} from '../CampusLandmarkData';
import {NORTH_GATE,NORTHEAST_GATE} from '../CampusTourData';
import {STREET_PROPS} from '../CampusStreetScenery';
import type {ArtKind} from './PrintedArt';
export type ShapeKind='rect'|'tree'|'pine'|'hill'|'arch'|'statue'|'lamp'|'hedge'|'triangle'|'grass'|'flower'|'statue-profile'|'tree-left'|'tree-right'|'pine-left'|'pine-right'|'hedge-left'|'hedge-right';
export type PiecePlan={id:string;x:number;z:number;yaw:number;w:number;d:number;h:number;base:number;art:ArtKind;kind:'box'|'cross'|'flap'|'polygon';shape?:ShapeKind;points?:readonly (readonly [number,number])[]};
export const FIELD_KINDS=new Set(['sports','tennis','court','pool','football','rong-plaza']);
export function blockPlan(b:CampusBlock):PiecePlan[]{
  const result:PiecePlan[]=[];
  const add=(x:number,z:number,w:number,d:number,h:number,art:ArtKind='red',yaw=0,kind:PiecePlan['kind']='box',shape?:ShapeKind,points?:PiecePlan['points'])=>{
    result.push({id:b.id+'-'+result.length,...localPoint(b,x,z),yaw:b.yaw+yaw,w,d,h,base:fieldElevation(b),art,kind,shape,points});
  };
  const bar=(x:number,z:number,w:number,d:number,h=1,art:ArtKind='red',yaw=0)=>add(x*b.width,z*b.depth,w*b.width,d*b.depth,h*b.height,art,yaw);
  const ring=(n:number,rx:number,rz:number,ir:number)=>{
    for(let i=0;i<n;i++){const a=(i+.5)*Math.PI*2/n;
      add(Math.cos(a)*b.width*rx,Math.sin(a)*b.depth*rz,Math.max(3,2*Math.sin(Math.PI/n)*Math.hypot(b.width*rx*Math.sin(a),b.depth*rz*Math.cos(a))),Math.min(b.width,b.depth)*ir,b.height*.82,'red',-a-Math.PI/2);}
  };
  const n=Number(b.id.split('-').pop());
  if(FIELD_KINDS.has(b.kind)){
    if(b.kind==='sports'||b.kind==='football')for(const s of [-1,1])add(0,s*b.depth*(b.kind==='sports'?.255:.46),b.width*(b.kind==='sports'?.134:.24),.12,2.3,'pier',0,'flap');
    if(b.kind==='tennis')for(const x of [-.235,.235])for(const z of [-.235,.235])add(x*b.width,z*b.depth,b.width*.38,.1,1.1,'pier',0,'flap');
    if(b.kind==='court')for(const s of [-1,1])add(s*b.width*.445,0,1.65,.1,3,'pier',Math.PI/2,'flap');
    return result;
  }
  switch(b.kind){
    case 'haiqin':{
      if(n===1){for(const s of [-1,1]){bar(0,s*.31,.94,.28,s===1?.87:1);bar(s*.415,0,.11,.36,.74);}break;}
      if(n===6){ring(8,.21,.36,.15);for(const s of [-1,1])bar(s*.37,0,.23,.82,.72);bar(0,.39,.24,.11,.28,'wall');break;}
      const band=n===4?.22:n===5?.26:.24;
      for(const s of [-1,1]){bar(0,s*(.482-band/2),.95,band,s===1?.84:.93);bar(s*(.482-band/2),0,band,1-2*band-.026,.84);}
      if(n===2||n===3)bar(0,0,n===2?.14:.18,1-2*band,n===3?.92:.72);
      if(n===4){bar(.09,0,.16,.49,.70);for(const s of [-1,1])bar(.18,s*.16,.29,.13,.67);}
      bar(0,.40,n===4?.44:.27,.09,.24,'wall');break;
    }
    case 'hanlin':case 'hanlin-annex':{
      const type=b.kind==='hanlin-annex'?n===1?4:n===2?3:6:n;
      if(type===1){for(const s of [-1,1])bar(0,s*.30,.94,.30,s===1?.9:1);bar(0,0,.23,.40,.69);}
      else if(type===2){bar(0,-.34,.94,.26);for(const s of [-1,1])bar(s*.35,.12,.25,.63,.84);}
      else if(type===3){for(const s of [-1,1]){bar(0,s*.34,.95,.25);bar(s*.36,0,.22,.50,.86);}bar(0,0,.17,.52,.70);}
      else if(type===4){bar(0,-.34,.94,.26);bar(-.34,.11,.26,.65,.89);bar(.20,.26,.42,.28,.78);}
      else if(type===6){bar(0,-.34,.94,.26);bar(-.34,.10,.27,.65,.87);bar(.30,.14,.28,.55,.82);bar(0,.33,.40,.25,.75);}
      else{bar(0,-.29,.95,.34);for(const s of [-1,1])bar(s*.25,.24,.44,.32,.78);}
      break;
    }
    case 'tianqin':bar(0,0,.23,.25,.84);for(let i=0;i<3;i++){const a=i*Math.PI*2/3;bar(-Math.sin(a)*b.depth*.245/b.width,-Math.cos(a)*.245,.20,.39,i===0?.90:.73,'red',a);}break;
    case 'gym':{
      add(0,0,b.width,b.depth,b.height*.70,'wall',0,'polygon',undefined,[[-.46,-.46],[-.16,-.46],[-.16,-.37],[.45,-.37],[.40,.03],[.25,.18],[.22,.47],[-.47,.41],[-.42,.05]]);
      bar(0,0,.63,.53,.91,'blue');break;
    }
    case 'music':add(0,0,b.width*.90,b.depth*.92,b.height*.64,'wall',0,'polygon',undefined,ellipse(12));bar(0,0,.44,.49,.83,'wall');break;
    case 'canteen':add(0,-b.depth*.08,b.width*.94,b.depth*.80,b.height*.82,'red',0,'polygon',undefined,ellipse(10));bar(0,.27,.78,.28,.60);break;
    case 'statue':{
      // Layered stone podium plus a thick printed frontal sculpture and
      // narrower profile cards. All are attached to the same base elevation.
      for(let i=0;i<4;i++){add(0,0,b.width*(1-i*.15),b.depth*(1-i*.13),.6,'pier');result[result.length-1]!.base=i*.6;}
      add(0,0,b.width*.4,b.depth*.38,1.8,'pier');result[result.length-1]!.base=2.4;
      add(0,0,b.width*.48,b.depth*.46,.3,'pier');result[result.length-1]!.base=4.2;
      add(0,0,b.width*.52,.34,b.height-4.5,'statue',0,'flap','statue');result[result.length-1]!.base=4.5;
      for(const x of [-.23,.23]){add(x,0,b.width*.24,.18,b.height-4.5,'statue-side',Math.PI/2,'flap','statue-profile');result[result.length-1]!.base=4.5;}
      break;
    }
    case 'academician':for(const s of [-1,1])bar(s*.24,-.06,.43,.68,.77,'wall');break;
    case 'jinyuan':bar(0,0,.97,.97,1,'tower');break;
    case 'jinfood':case 'lifood':bar(0,0,.97,.97,1,'red');bar(0,.48,.34,.03,.38,'blue');break;
    case 'tongyuan':bar(0,0,1,1,1,'wall');break;
    case 'rong-arc':for(let i=0;i<7;i++){const t=(i-3)/3;bar(t*.41,.28-.50*t*t,.15,.47,.84+.12*Math.abs(t),'wall',Math.atan(-t*b.depth*.85/b.width));}break;
    case 'rong-fan':for(let i=0;i<5;i++){const a=(i-2)*.29;bar(-.22+Math.cos(a)*(.23+.17),Math.sin(a)*(.43-.17*b.width/b.depth),.56,.17,.85+.07*(2-Math.abs(i-2)),'wall',-a);}break;
    case 'dorm':bar(0,0,1,1,1,'wall');break;
    default:bar(0,0,1,1,1,b.kind==='gatepost'?'red':'wall');
  }return result;
}
function ellipse(n:number):[number,number][]{return Array.from({length:n},(_,i)=>[.5*Math.cos(i*2*Math.PI/n),.5*Math.sin(i*2*Math.PI/n)]);}
export function storybookPlan(){
  const out=CAMPUS_BLOCKS.flatMap(blockPlan);
  const put=(p:Omit<PiecePlan,'base'>,base=0)=>out.push({...p,base:base+campusGroundHeight(p.x,p.z)});
  for(const l of LANDMARKS){
    if(l.id==='teaching'){
      const n=Math.ceil(TEACH_LENGTH/30),w=TEACH_LENGTH/n;
      for(let i=0;i<n;i++)put({id:'teaching-section-'+i,...localPoint(l,-TEACH_LENGTH/2+(i+.5)*w,0),yaw:l.yaw,w,d:TEACH_DEPTH,h:l.height-TEACH_CLEAR_HEIGHT,art:'teaching',kind:'box'},TEACH_CLEAR_HEIGHT);
      TEACH_PIERS.forEach((p,i)=>put({id:'teaching-pier-'+i,...localPoint(l,p.x,p.z),yaw:l.yaw,w:2.1,d:2.1,h:TEACH_CLEAR_HEIGHT,art:'pier',kind:'box'}));
    }else if(l.id==='rainbow'){
      put({id:'rainbow-arch',x:l.x,z:l.z,yaw:l.yaw,w:GATE_SPAN,d:2.8,h:GATE_RISE,art:'arch',kind:'flap',shape:'arch'});
    }else put({id:l.id,x:l.x,z:l.z,yaw:l.yaw,w:BOOK_WING_WIDTH,d:BOOK_WING_DEPTH,h:l.height,art:'book',kind:'box'});
  }
  put({id:'book-connector',...BOOK_CONNECTOR,w:BOOK_CONNECTOR.width,d:BOOK_CONNECTOR.depth,h:4.1,art:'wall',kind:'box'});
  put({id:'north-gate-header',...NORTH_GATE,yaw:0,w:29,d:1.25,h:1.4,art:'wall',kind:'flap'},6.3);
  put({id:'northeast-gate-header',...NORTHEAST_GATE,w:29,d:1.25,h:1.4,art:'wall',kind:'flap'},6.3);
  CAMPUS_TREES.forEach((t,i)=>put({id:'tree-'+i,x:t.x,z:t.z,yaw:t.yaw,w:t.size*.78,d:.14,h:t.size,art:'tree',kind:'cross',shape:t.variant%3===0?'pine':'tree'}));
  HILLS.forEach(p=>{for(let i=-2;i<=2;i++){const f=1-Math.abs(i)*.19;put({id:p.id+'-sail-'+i,x:p.x,z:p.z+i*p.rz*.25,yaw:0,w:p.rx*1.8*f,d:.5,h:p.height*f,art:'hill',kind:'flap',shape:'hill'});}});
  STREET_PROPS.forEach((p,i)=>put({id:'street-'+i,x:p.x,z:p.z,yaw:p.yaw,w:p.kind==='lamp'?1.8:2.3,d:.15,h:p.kind==='lamp'?4.2:p.kind==='bench'?1.1:1.05,art:p.kind==='planter'?'hedge':p.kind==='lamp'?'lamp':'bench',kind:p.kind==='planter'?'cross':'flap',shape:p.kind==='lamp'?'lamp':p.kind==='planter'?'hedge':'rect'}));
  GARDEN_DETAILS.forEach(p=>put({id:p.id,x:p.x,z:p.z,yaw:p.yaw,w:p.w,d:.045,h:p.h,art:p.kind==='grass'?'grass':'flower',kind:'flap',shape:p.kind}));
  return out;
}
