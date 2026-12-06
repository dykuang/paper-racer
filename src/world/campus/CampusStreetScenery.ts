import {campusGroundHeight} from './CampusGround';
import * as THREE from 'three';
import { createPaperMaterial } from '../PaperMaterial';
import { CAMPUS_TREES,insideOpenSpace,insideEnvironment,roadsideStations } from './CampusEnvironmentData';
import { insideLandmark } from './CampusLandmarkData';
import { tourRoadDistance } from './CampusTourData';
export type StreetProp={x:number;z:number;yaw:number;kind:'lamp'|'bench'|'planter'};
export const STREET_PROPS:StreetProp[]=(()=>{
  const props:StreetProp[]=[];
  // One furnishing pocket per suitable station. Avoid entrances, road junctions,
  // all fixed structures, water, tree trunks and intentionally open lawn.
  for(const p of roadsideStations(28)){
    if(props.length>=180)break;
    for(const side of [p.road%2?1:-1,p.road%2?-1:1]){
      let placed=false;
      for(const offset of [10.5,13,16,20]){
        const x=p.x-p.uz*offset*side,z=p.z+p.ux*offset*side;
        if(tourRoadDistance(x,z)<9.5||insideEnvironment(x,z,3)||insideLandmark(x,z,4)||
          insideOpenSpace(x,z,4)||CAMPUS_TREES.some(t=>Math.hypot(x-t.x,z-t.z)<4)||
          props.some(t=>Math.hypot(x-t.x,z-t.z)<13))continue;
        const kind=props.length%4===0?'bench':props.length%4===1?'planter':'lamp';
        props.push({x,z,yaw:Math.atan2(-p.uz,p.ux),kind});placed=true;break;
      }
      if(placed)break;
    }
  }return props;
})();
type Part={x:number;y:number;z:number;w:number;h:number;d:number;yaw:number};
export function createStreetScenery(){
  const g=new THREE.Group();g.name='campus-street-scenery';
  const lists:Record<string,Part[]>={stone:[],wood:[],dark:[],cream:[],green:[],pink:[]};
  for(const p of STREET_PROPS){
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
    const add=(key:string,x:number,y:number,z:number,w:number,h:number,d:number)=>lists[key]!.push({x:p.x+x*c+z*s,z:p.z-x*s+z*c,y,w,h,d,yaw:p.yaw});
    if(p.kind==='lamp'){
      add('stone',0,.13,0,.54,.26,.54);add('dark',0,2.15,0,.16,4.2,.16);
      add('dark',.43,4.2,0,.92,.13,.15);add('cream',.85,4.08,0,.44,.24,.30);
    }else if(p.kind==='bench'){
      for(const x of [-.85,.85])add('dark',x,.28,0,.13,.56,.45);
      add('wood',0,.60,0,2.15,.13,.56);add('wood',0,.97,.24,2.15,.35,.10);
      add('stone',0,.055,0,2.65,.11,1.0);
    }else{
      add('stone',0,.21,0,2.3,.42,1.25);add('green',0,.46,0,2.05,.34,1.02);
      for(let i=-2;i<=2;i++)add('pink',i*.38,.73,0,.23,.27,.27);
    }
  }
  const palette:Record<string,number>={stone:0xc7b89c,wood:0xa77752,dark:0x57675d,cream:0xf0e6bd,green:0x779860,pink:0xd29184};
  const dummy=new THREE.Object3D();
  for(const [key,parts] of Object.entries(lists)){
    if(!parts.length)continue;
    const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),createPaperMaterial('cardstock',palette[key]!),parts.length);
    parts.forEach((p,i)=>{dummy.position.set(p.x,p.y+campusGroundHeight(p.x,p.z),p.z);dummy.rotation.set(0,p.yaw,0);dummy.scale.set(p.w,p.h,p.d);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
    mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.receiveShadow=true;mesh.name='street-'+key;g.add(mesh);
  }return g;
}
