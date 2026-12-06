import * as THREE from 'three';
import {createPaperMaterial} from '../PaperMaterial';
import {MAIN_LAKE_WATER_Y,planPoint} from './CampusEnvironmentData';

// Schematic positions, shared by the two 3D styles and map. The bridge is
// a pedestrian landscape feature, not a vehicle link over the lake collider.
const west=planPoint(931,650),east=planPoint(1062,650);
export const LAKE_BRIDGE={westX:west.x,eastX:east.x,z:west.z,width:4.8};
export const DRAGON_BOATS=[
  {...planPoint(1006,547),yaw:-.18,color:0xb55240},
  {...planPoint(1027,555),yaw:-.18,color:0x477d61}
] as const;
export function bridgeDeckY(x:number){
  const t=Math.max(0,Math.min(1,(x-LAKE_BRIDGE.westX)/(LAKE_BRIDGE.eastX-LAKE_BRIDGE.westX)));
  return .23+.95*Math.sin(Math.PI*t)**2;
}
function batch(g:THREE.Group,name:string,material:THREE.Material,parts:{x:number;y:number;z:number;w:number;h:number;d:number;roll?:number}[]){
  const m=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),material,parts.length),o=new THREE.Object3D();
  m.name=name;parts.forEach((p,i)=>{o.position.set(p.x,p.y,p.z);o.scale.set(p.w,p.h,p.d);o.rotation.set(0,0,p.roll??0);o.updateMatrix();m.setMatrixAt(i,o.matrix);});
  m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();m.receiveShadow=true;g.add(m);
}
export function createLakeFeatures(){
  const root=new THREE.Group();root.name='campus-lake-features';
  const timber=createPaperMaterial('cardstock',0xc9b28c),cream=createPaperMaterial('cardstock',0xe9dfc5),edge=createPaperMaterial('cutEdge',0x9a7853);
  const red=createPaperMaterial('cardstock',0xbc5444),gold=createPaperMaterial('cardstock',0xe0b55e),black=createPaperMaterial('cardstock',0x443d33);
  const bridge=new THREE.Group();bridge.name='ruohai-east-west-footbridge';
  const b=LAKE_BRIDGE,len=b.eastX-b.westX,n=Math.ceil(len/3),step=len/n;
  const deck=[],rail=[],posts=[],piers=[];
  for(let i=0;i<n;i++){
    const a=b.westX+i*step,c=a+step,x=(a+c)/2,y=bridgeDeckY(x),roll=Math.atan2(bridgeDeckY(c)-bridgeDeckY(a),step);
    deck.push({x,y:y-.16,z:b.z,w:step+.035,h:.32,d:b.width,roll});
    for(const side of [-1,1]){
      rail.push({x,y:y+1.02,z:b.z+side*(b.width/2-.15),w:step+.035,h:.16,d:.16,roll});
      posts.push({x:a,y:bridgeDeckY(a)+.53,z:b.z+side*(b.width/2-.15),w:.18,h:1.06,d:.18});
    }
    if(i%5===2)piers.push({x,y:(y-2.7)/2,z:b.z,w:1.15,h:y+2.7,d:2.4});
  }
  for(const side of [-1,1])posts.push({x:b.eastX,y:bridgeDeckY(b.eastX)+.53,z:b.z+side*(b.width/2-.15),w:.18,h:1.06,d:.18});
  batch(bridge,'bridge-deck',timber,deck);batch(bridge,'bridge-handrails',cream,rail);batch(bridge,'bridge-balusters',cream,posts);batch(bridge,'bridge-piers',edge,piers);root.add(bridge);
  for(const [i,p] of DRAGON_BOATS.entries()){
    const boat=new THREE.Group();boat.name='ruohai-dragon-boat-'+(i+1);boat.position.set(p.x,MAIN_LAKE_WATER_Y+.04,p.z);boat.rotation.y=p.yaw;
    const body=createPaperMaterial('cardstock',p.color);
    const shape=new THREE.Shape([[-8,0],[-6.9,-.65],[-3,-1.02],[3,-1.02],[6.9,-.65],[8,0],[6.9,.65],[3,1.02],[-3,1.02],[-6.9,.65]].map(([x,z])=>new THREE.Vector2(x!,-z!)));
    const geo=new THREE.ExtrudeGeometry(shape,{depth:.56,bevelEnabled:false});geo.rotateX(-Math.PI/2);
    const hull=new THREE.Mesh(geo,[body,edge]);hull.position.y=-.16;hull.name='dragon-boat-hull';boat.add(hull);
    const inner=new THREE.Shape([[-6.7,0],[-5.3,-.68],[5.3,-.68],[6.7,0],[5.3,.68],[-5.3,.68]].map(([x,z])=>new THREE.Vector2(x!,-z!)));
    const floorGeo=new THREE.ShapeGeometry(inner);floorGeo.rotateX(-Math.PI/2);const floor=new THREE.Mesh(floorGeo,timber);floor.position.y=.405;boat.add(floor);
    const seats=Array.from({length:12},(_,j)=>({x:(j-5.5)*.93,y:.49,z:0,w:.21,h:.16,d:1.42}));
    batch(boat,'dragon-boat-seats',cream,seats);
    const headShape=new THREE.Shape([[6.75,.38],[7.2,1.15],[7.05,1.8],[7.55,2.0],[7.8,1.7],[8.65,1.55],[8.95,1.2],[8.75,.97],[8.15,.99],[7.85,.45]].map(([x,y])=>new THREE.Vector2(x!,y!)));
    const headGeo=new THREE.ExtrudeGeometry(headShape,{depth:.42,bevelEnabled:false});headGeo.translate(0,0,-.21);
    const head=new THREE.Mesh(headGeo,[gold,red]);head.name='dragon-boat-dragon-head';boat.add(head);
    const tailShape=new THREE.Shape([[-7.8,.25],[-8.6,1.2],[-8.6,1.8],[-8.0,1.45],[-7.2,.45]].map(([x,y])=>new THREE.Vector2(x!,y!)));
    const tailGeo=new THREE.ExtrudeGeometry(tailShape,{depth:.18,bevelEnabled:false});tailGeo.translate(0,0,-.09);boat.add(new THREE.Mesh(tailGeo,[gold,body]));
    for(const side of [-1,1]){const eye=new THREE.Mesh(new THREE.SphereGeometry(.11,6,4),black);eye.position.set(7.94,1.55,side*.24);boat.add(eye);}
    root.add(boat);
  }return root;
}
