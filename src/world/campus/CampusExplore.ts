import {campusGroundHeight} from './CampusGround';
import * as THREE from 'three';
import { createPaperMaterial } from '../PaperMaterial';
import { GUIDE_POINTS,storyFold } from './CampusStory';
import { nearestTourPoint } from './CampusAutoRoute';
import { canTourDrive,onTourRoad } from './CampusDrive';
import { insideOpenSpace,LAKES } from './CampusEnvironmentData';
import { STREET_PROPS } from './CampusStreetScenery';

type Point=(typeof GUIDE_POINTS)[number];
export type ExhibitKind='book'|'teaching'|'arch'|'court'|'water'|'radial'|'hall';
export type Discovery={id:string;title:string;kind:ExhibitKind;question:string;options:readonly string[];answer:number;symbol:string};
const book={title:'展开书卷',kind:'book',question:'图书馆与行政楼共同形成什么轮廓？',options:['书卷','圆形体育场','八角庭院'],answer:0,symbol:'▤'} as const;
const water={title:'湖面纸船',kind:'water',question:'这里的纸艺湖岸采用什么表现方式？',options:['玻璃盒','层叠纸片','金属网'],answer:1,symbol:'≈'} as const;
export function discoveryFor(p:Point):Discovery|undefined{
  let d:Omit<Discovery,'id'>|undefined;
  if(p.id==='library'||p.id==='administration')d=book;
  else if(p.id==='teaching')d={title:'架空教学楼',kind:'teaching',question:'车辆如何穿过公共教学楼？',options:['飞过屋顶','走地下隧道','穿过架空底层'],answer:2,symbol:'▥'};
  else if(p.id==='rainbow')d={title:'折起彩虹门',kind:'arch',question:'彩虹门的标志形态是什么？',options:['蓝色弧带与橙色支撑','方形庭院','白色圆环'],answer:0,symbol:'∩'};
  else if(LAKES.some(l=>l.id===p.id))d=water;
  else if(p.id.startsWith('haiqin-')||p.id==='district-海琴楼群'||p.id.startsWith('hanlin-')||p.name.includes('翰林')||p.name.includes('瀚林'))d={title:'庭院折页',kind:'court',question:'楼群的围合式布局在中央留下什么？',options:['停车坡道','庭院空间','封闭屋顶'],answer:1,symbol:'▣'};
  else if(p.name.includes('天琴'))d={title:'三翼天琴',kind:'radial',question:'天琴中心模型有几条主要建筑翼？',options:['两条','四条','三条'],answer:2,symbol:'✳'};
  else if(p.name.includes('音乐厅'))d={title:'环形音乐厅',kind:'hall',question:'音乐厅的俯视轮廓接近什么形状？',options:['椭圆','长直线','三角形'],answer:0,symbol:'◎'};
  return d?{id:p.id,...d}:undefined;
}
export const DISCOVERIES=GUIDE_POINTS.flatMap(p=>{const d=discoveryFor(p);return d?[d]:[];});
export const DISCOVERY_KEY='paper-racer:campus-discoveries:v1';
export function loadDiscoveries(storage:Pick<Storage,'getItem'>):Set<string>{
  try{const a:unknown=JSON.parse(storage.getItem(DISCOVERY_KEY)??'[]');return new Set(Array.isArray(a)?a.filter((id):id is string=>typeof id==='string'&&DISCOVERIES.some(d=>d.id===id)):[]);}catch{return new Set();}
}
export function saveDiscoveries(storage:Pick<Storage,'setItem'>,ids:Set<string>){try{storage.setItem(DISCOVERY_KEY,JSON.stringify([...ids]));}catch{}}
export function canExplore(p:Point,x:number,z:number){
  const a=nearestTourPoint(p.x,p.z).point;
  return Math.hypot(x-a[0],z-a[1])<=42;
}
// A single reusable exhibit beside the road, separate from live building
// collision. Rigid hinged cards unfold on a small display plinth. 
export function exhibitPosition(p:Point):THREE.Vector3|null{
  const a=nearestTourPoint(p.x,p.z).point;
  for(let r=15;r<=45;r+=3)for(let i=0;i<24;i++){
    const q=i*Math.PI/12,x=a[0]+Math.cos(q)*r,z=a[1]+Math.sin(q)*r;
    if(onTourRoad(x,z)||insideOpenSpace(x,z,5)||STREET_PROPS.some(t=>Math.hypot(t.x-x,t.z-z)<6))continue;
    if([[0,0],[4,4],[4,-4],[-4,4],[-4,-4]].every(([dx,dz])=>canTourDrive(x+dx!,z+dz!)&&!onTourRoad(x+dx!,z+dz!)))return new THREE.Vector3(x,.04+campusGroundHeight(x,z),z);
  }
  return null;
}
export class CampusExhibit{
  readonly group=new THREE.Group();
  private pieces:THREE.Group[]=[];
  private age=0;
  private current?:ExhibitKind;
  private readonly mat=createPaperMaterial('cardstock',0xf2e6cd);
  private readonly red=createPaperMaterial('cardstock',0xb46750);
  private readonly teal=createPaperMaterial('cardstock',0x609699);
  private readonly gold=createPaperMaterial('cardstock',0xd6a253);
  private readonly edge=createPaperMaterial('cutEdge',0xae9878);
  private readonly geo=new THREE.BoxGeometry(1,1,1);
  constructor(private readonly reducedMotion=false){this.group.name='campus-discovery-exhibit';this.group.visible=false;}
  private box(parent:THREE.Group,m:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number){
    const mesh=new THREE.Mesh(this.geo,m);mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);return mesh;
  }
  private hinge(x:number,z:number,yaw=0){
    const base=new THREE.Group();base.position.set(x,.25,z);base.rotation.y=yaw;this.group.add(base);
    const pivot=new THREE.Group();base.add(pivot);this.pieces.push(pivot);return pivot;
  }
  open(kind:ExhibitKind,position:THREE.Vector3){
    this.group.clear();this.pieces=[];this.age=0;this.current=kind;this.group.position.copy(position);this.group.visible=true;
    this.box(this.group,this.edge,0,.09,0,8,.18,8);this.box(this.group,this.mat,0,.23,0,7.7,.12,7.7);
    const wall=(x:number,z:number,w:number,yaw:number,h=2.6,m=this.red)=>{
      const g=this.hinge(x,z,yaw);this.box(g,m,0,h/2,0,w,h,.27);
      for(let i=0;i<3;i++)this.box(g,this.mat,0,.55+i*.65,.17,w*.91,.09,.10);
      return g;
    };
    if(kind==='book'){
      for(const s of [-1,1]){const g=this.hinge(s*.1,0,s*.30);this.box(g,this.teal,s*1.65,1.8,0,3.2,3.6,.38);for(let i=0;i<5;i++)this.box(g,this.mat,s*1.65,.45+i*.65,.25,3.15,.13,.13);}
    }else if(kind==='teaching'){
      for(let i=0;i<3;i++){const g=this.hinge((i-1)*2.25,0);for(const x of [-.8,.8])this.box(g,this.mat,x,.65,0,.2,1.3,.25);this.box(g,this.teal,0,2.05,0,2.15,1.45,.6);this.box(g,[this.red,this.gold,this.teal][i]!,0,2.05,.39,.5,.5,.12);}
    }else if(kind==='arch'){
      // individual blue arch segments hinged in sequence from the paper base
      for(let i=0;i<7;i++){const x=(i-3)*.91,h=2.7*(1-(x/3.3)**2);const g=this.hinge(x,0);const b=this.box(g,this.teal,0,h+.28,0,1.05,.34,.32);b.rotation.z=Math.atan(-2*2.7*x/(3.3**2));if(i===1||i===5)this.box(g,this.gold,0,h/2,0,.18,h,.22);}
    }else if(kind==='court'){
      for(const s of [-1,1]){wall(0,s*2.3,5.1,0,2.2);wall(s*2.3,0,4.3,Math.PI/2,1.9);}
      this.box(this.group,this.teal,0,.31,0,2.8,.08,2.8);
    }else if(kind==='radial'){
      for(let i=0;i<3;i++){const g=this.hinge(0,0,i*Math.PI*2/3);this.box(g,this.teal,0,1.15,-1.9,1.35,2.3,3.2);this.box(g,this.mat,0,2.36,-1.9,1.5,.14,3.4);}
    }else if(kind==='hall'){
      for(let i=0;i<12;i++){const a=i*Math.PI/6;wall(2.4*Math.cos(a),2.4*Math.sin(a),1.4,Math.PI/2-a,1.7,this.mat);}
      this.box(this.group,this.teal,0,.35,0,2.2,.2,2.2);
    }else{
      this.box(this.group,this.teal,0,.32,0,7.1,.10,7.1);
      const boat=this.hinge(0,0);const sail=this.box(boat,this.mat,0,.95,0,.12,1.7,1.3);sail.rotation.x=.25;
      this.box(boat,this.gold,0,.2,0,.7,.3,2.1);
      for(const s of [-1,1]){const g=this.hinge(s*2.2,1.4);for(let j=0;j<4;j++){const m=this.box(g,this.red,0,.32,0,.52,.13,1.1);m.rotation.y=j*Math.PI/4;}}
      for(let i=0;i<3;i++)this.box(this.group,this.mat,0,.41,-2+i*.55,2.4-i*.45,.025,.05);
    }
    this.update(0);
  }
  update(dt:number){
    if(!this.group.visible)return;this.age+=Math.max(0,dt);
    this.pieces.forEach((p,i)=>{p.rotation.x=this.reducedMotion?0:storyFold(this.age-i*.10);});
    if(this.current==='water'&&!this.reducedMotion&&this.age>1.4&&this.pieces[0])this.pieces[0].rotation.z=.07*Math.sin(this.age*2);
  }
  hide(){this.group.visible=false;}
  dispose(){this.group.clear();this.geo.dispose();for(const m of [this.mat,this.red,this.teal,this.gold,this.edge])m.dispose();}
}
