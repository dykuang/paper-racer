import {campusGroundHeight} from './CampusGround';
import * as THREE from 'three';
import {paperLightPreset,type ShadowQuality} from '../PaperLighting';
import type {CarModel} from '../../vehicle/CarModel';
import {roadsideStations} from './CampusEnvironmentData';
import {STREET_PROPS} from './CampusStreetScenery';
import {onTourRoad,canTourDrive} from './CampusDrive';
import {DEFAULT_CAMPUS_CONDITIONS,type CampusConditions,type Season} from './CampusConditions';
export function campusLight(c:CampusConditions,storyCamera=false){
  const base=paperLightPreset(c.weather,c.time);
  const background=c.time==='night'?0x33465e:c.time==='dusk'?0xd6af9f:c.time==='dawn'?0xe5d7c6:c.weather==='rain'?0xb8c6cd:c.weather==='fog'?0xd4dad5:0xe8dfcf;
  const fogColor=c.weather==='fog'&&c.time!=='night'?0xcbd5d2:background;
  const near=c.weather==='fog'?(storyCamera?75:22):c.weather==='rain'?(storyCamera?125:65):(storyCamera?190:130);
  const far=c.weather==='fog'?(storyCamera?190:115):c.weather==='rain'?(storyCamera?265:180):(storyCamera?340:225);
  return {...base,background,fogColor,near,far,pageTint:c.time==='night'?0x8495b1:c.time==='dusk'?0xe0b4a1:c.time==='dawn'?0xf1d8bd:c.weather==='rain'?0xbdcbd2:c.weather==='fog'?0xd9ddd4:0xffffff};
}
type Colored=THREE.Material&{color:THREE.Color};
export function collectSeasonMaterials(world:THREE.Object3D){
  const out=new Map<Colored,THREE.Color>();
  // Classic world has independent per-material colors (only paper textures are cached).
  // Green terrain, tree and grass materials change; bricks, water, glass stay unchanged.
  const hsl={h:0,s:0,l:0};
  world.traverse(o=>{
    if(!(o instanceof THREE.Mesh)||o.name==='storybook-printed-page')return;
    for(const m of Array.isArray(o.material)?o.material:[o.material]){
      const c=(m as Colored).color;if(!c)continue;c.getHSL(hsl);
      if(hsl.h>.16&&hsl.h<.43&&hsl.s>.08&&hsl.l>.12&&!out.has(m as Colored))out.set(m as Colored,c.clone());
    }
  });return out;
}
export function applySeasonColors(items:Map<Colored,THREE.Color>,season:Season){
  for(const [m,original] of items){
    m.color.copy(original);
    if(season==='spring')m.color.offsetHSL(.012,.07,.07);
    if(season==='autumn')m.color.offsetHSL(-.13,.10,-.025);
    if(season==='winter')m.color.offsetHSL(.028,-.12,.025);
  }
}
const wrap=(v:number,n:number)=>((v%n)+n)%n;
export class CampusAtmosphere{
  readonly root=new THREE.Group();
  private readonly rain:THREE.LineSegments;
  private readonly leaves:THREE.InstancedMesh;
  private readonly puddles:THREE.InstancedMesh;
  private readonly puddleStations:{x:number;z:number;yaw:number}[];
  private lastLampCount='';
  private lastPuddleCount='';
  private readonly lampBulbs:THREE.InstancedMesh;
  private readonly headlights=new THREE.Group();
  private readonly nearby:THREE.PointLight[]=[];
  private readonly lamps=STREET_PROPS.filter(p=>p.kind==='lamp');
  private readonly seed:number[][]=[];
  private readonly dummy=new THREE.Object3D();
  private time=0;
  private condition:CampusConditions={...DEFAULT_CAMPUS_CONDITIONS};
  private count:number;
  private readonly leafCount:number;
  constructor(quality:ShadowQuality,private readonly reduced:boolean,private readonly storybook=false){
    this.root.name='campus-atmosphere';this.count=quality==='low'?95:quality==='medium'?190:300;this.leafCount=quality==='low'?18:quality==='medium'?36:60;
    let seed=857;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    for(let i=0;i<Math.max(this.count,this.leafCount);i++)this.seed.push([rnd(),rnd(),rnd(),rnd()]);
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(this.count*6),3).setUsage(THREE.DynamicDrawUsage));
    this.rain=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:0xcfe4ee,transparent:true,opacity:.55,depthWrite:false}));this.rain.name='campus-rain';this.rain.frustumCulled=false;this.root.add(this.rain);
    const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.Float32BufferAttribute([-.14,0,0,0,0,.22,.14,0,0,0,0,-.22],3));lg.setIndex([0,1,2,0,2,3]);
    this.leaves=new THREE.InstancedMesh(lg,new THREE.MeshBasicMaterial({color:0xc19a4e,side:THREE.DoubleSide,transparent:true,opacity:.85,depthWrite:false}),this.leafCount);this.leaves.name='campus-season-leaves';this.leaves.frustumCulled=false;this.root.add(this.leaves);
    const stations=this.puddleStations=roadsideStations(65).filter((p,i)=>i%2===0).flatMap(p=>{
      const x=p.x-p.uz*2.5,z=p.z+p.ux*2.5;
      if(![-2.7,0,2.7].every(a=>[-.85,0,.85].every(b=>{const px=x+p.ux*a-p.uz*b,pz=z+p.uz*a+p.ux*b;return onTourRoad(px,pz)&&canTourDrive(px,pz);})))return [];
      return [{x,z,yaw:Math.atan2(-p.uz,p.ux)}];
    }).slice(0,100);
    const pg=new THREE.CircleGeometry(.5,18);pg.rotateX(-Math.PI/2);
    this.puddles=new THREE.InstancedMesh(pg,new THREE.MeshBasicMaterial({color:0x7896a4,transparent:true,opacity:.48,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4}),stations.length);this.puddles.name='campus-road-puddles';
    stations.forEach((p,i)=>{this.dummy.position.set(p.x,.055+campusGroundHeight(p.x,p.z),p.z);this.dummy.rotation.set(0,p.yaw,0);this.dummy.scale.set(5.4,1,1.7);this.dummy.updateMatrix();this.puddles.setMatrixAt(i,this.dummy.matrix);});this.puddles.instanceMatrix.needsUpdate=true;this.puddles.computeBoundingSphere();this.root.add(this.puddles);
    this.lampBulbs=new THREE.InstancedMesh(new THREE.BoxGeometry(.44,.24,.30),new THREE.MeshBasicMaterial({color:0xffdfa0}),this.lamps.length);
    this.lampBulbs.name='campus-lamp-glow';this.lamps.forEach((p,i)=>{this.dummy.position.set(p.x+.85*Math.cos(p.yaw),4.08+campusGroundHeight(p.x,p.z),p.z-.85*Math.sin(p.yaw));this.dummy.rotation.set(0,p.yaw,0);this.dummy.scale.setScalar(1);this.dummy.updateMatrix();this.lampBulbs.setMatrixAt(i,this.dummy.matrix);});this.lampBulbs.instanceMatrix.needsUpdate=true;this.lampBulbs.computeBoundingSphere();this.root.add(this.lampBulbs);
    for(let i=0;i<(quality==='high'?3:2);i++){const l=new THREE.PointLight(0xffcc86,140,28,2);this.nearby.push(l);this.root.add(l);}
    for(const x of [-.48,.48]){
      const light=new THREE.SpotLight(0xffedc4,1000,50,Math.PI/6,.6,2);light.position.set(x,.75,-1.5);light.target.position.set(x*1.6,-.4,-22);this.headlights.add(light,light.target);
    }this.root.add(this.headlights);this.setConditions(this.condition);
  }
  setConditions(c:CampusConditions){
    this.condition={...c};this.lastLampCount=this.lastPuddleCount='';this.puddles.visible=c.weather==='rain';
    (this.leaves.material as THREE.MeshBasicMaterial).color.setHex(c.season==='spring'?0xe9aaa9:0xc19a4e);
    this.rain.visible=false;this.leaves.visible=false;this.lampBulbs.visible=c.time==='night'||c.time==='dusk';this.headlights.visible=c.time==='night'||c.time==='dusk'||c.weather==='fog'||c.weather==='rain';
    this.nearby.forEach(l=>l.visible=false);
  }
  update(car:CarModel,dt:number,driving:boolean,revealed:(x:number,z:number)=>boolean=()=>true){
    if(!this.reduced)this.time+=Math.min(.1,Math.max(0,dt));
    const c=this.condition,t=this.time;
    this.rain.visible=driving&&c.weather==='rain'&&!this.reduced;this.leaves.visible=driving&&(c.season==='spring'||c.season==='autumn')&&!this.reduced;
    const a=this.rain.geometry.getAttribute('position');
    if(this.rain.visible){
      this.rain.position.copy(car.root.position);
      for(let i=0;i<this.count;i++){const s=this.seed[i]!,x=wrap(s[0]!*65+t*1.5,65)-32.5,y=wrap(s[1]!*35-t*19,35),z=s[2]!*75-37.5;a.setXYZ(i*2,x,y,z);a.setXYZ(i*2+1,x+.24,y+1.2,z+.1);}a.needsUpdate=true;
    }
    if(this.leaves.visible){
      for(let i=0;i<this.leafCount;i++){const s=this.seed[i]!;this.dummy.position.set(car.root.position.x+wrap(s[0]!*55+t*1.6,55)-27.5,1+wrap(s[1]!*10-t*.7,10),car.root.position.z+wrap(s[2]!*60+t*.4,60)-30);this.dummy.rotation.set(t+s[3]!*6,t*.5+s[1]!*6,t*.8);this.dummy.scale.setScalar(.75+s[3]!*.6);this.dummy.updateMatrix();this.leaves.setMatrixAt(i,this.dummy.matrix);}this.leaves.instanceMatrix.needsUpdate=true;
    }
    this.headlights.position.copy(car.root.position);this.headlights.rotation.copy(car.root.rotation);
    this.headlights.visible=driving&&(c.time==='night'||c.time==='dusk'||c.weather!=='clear');
    car.headlightMaterial.emissive.setHex(this.headlights.visible?0xffd989:0);car.headlightMaterial.emissiveIntensity=this.headlights.visible?1.5:0;
    const dark=c.time==='night'||c.time==='dusk';
    // Stable order and revealed-set signature: repack only when the set
    // changes. No dynamic instance uploads for clear daytime.
    if(c.weather==='rain'){
      const stations=this.puddleStations.filter(p=>revealed(p.x,p.z));
      const signature=stations.map(p=>p.x+','+p.z).join(';')+'#';
      if(signature!==this.lastPuddleCount){this.lastPuddleCount=signature;
        stations.forEach((p,i)=>{this.dummy.position.set(p.x,.055+campusGroundHeight(p.x,p.z),p.z);this.dummy.rotation.set(0,p.yaw,0);this.dummy.scale.set(5.4,1,1.7);this.dummy.updateMatrix();this.puddles.setMatrixAt(i,this.dummy.matrix);});
        this.puddles.count=stations.length;this.puddles.instanceMatrix.needsUpdate=true;
      }
    }
    this.lampBulbs.visible=dark;
    const lit=dark?this.lamps.filter(p=>revealed(p.x,p.z)):[];
    if(dark){
      const signature=lit.map(p=>p.x+','+p.z).join(';')+'#';
      if(signature!==this.lastLampCount){this.lastLampCount=signature;
        const offset=this.storybook?.76:.85,y=this.storybook?3.68:4.08;
        lit.forEach((p,i)=>{this.dummy.position.set(p.x+offset*Math.cos(p.yaw),y+campusGroundHeight(p.x,p.z),p.z-offset*Math.sin(p.yaw));this.dummy.rotation.set(0,p.yaw,0);this.dummy.scale.setScalar(1);this.dummy.updateMatrix();this.lampBulbs.setMatrixAt(i,this.dummy.matrix);});
        this.lampBulbs.count=lit.length;this.lampBulbs.instanceMatrix.needsUpdate=true;
      }
    }
    const nearest=dark&&driving?lit.map(p=>({p,d:(p.x-car.root.position.x)**2+(p.z-car.root.position.z)**2})).sort((a,b)=>a.d-b.d):[];
    this.nearby.forEach((l,i)=>{const p=nearest[i];l.visible=!!p&&p.d<45*45;if(p)l.position.set(p.p.x,4.15+campusGroundHeight(p.p.x,p.p.z),p.p.z);});
  }
}
