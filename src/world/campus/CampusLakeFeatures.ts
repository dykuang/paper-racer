import * as THREE from 'three';
import {createPaperMaterial} from '../PaperMaterial';
import {MAIN_LAKE_WATER_Y,planPoint} from './CampusEnvironmentData';

// Schematic positions, shared by the two 3D styles and map. The bridge is
// a pedestrian landscape feature, not a vehicle link over the lake collider.
const west=planPoint(931,650),east=planPoint(1062,650);
export const LAKE_BRIDGE={westX:west.x,eastX:east.x,z:west.z,width:4.8};
export const DRAGON_BOATS=[
  {...planPoint(1007,553),yaw:Math.PI/2,color:0xb55240},
  {...planPoint(1027,553),yaw:Math.PI/2,color:0x477d61}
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
export function createLakeFeatures(paper=false){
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
    if(paper){root.add(createPaperDragonBoat(i,p));continue;}
    const boat=new THREE.Group();boat.name='ruohai-dragon-boat-'+(i+1);boat.position.set(p.x,MAIN_LAKE_WATER_Y+.04,p.z);boat.rotation.y=p.yaw;
    const body=createPaperMaterial('cardstock',p.color);
    const shape=new THREE.Shape([[-8,0],[-6.9,-.65],[-3,-1.02],[3,-1.02],[6.9,-.65],[8,0],[6.9,.65],[3,1.02],[-3,1.02],[-6.9,.65]].map(([x,z])=>new THREE.Vector2(x!,-z!)));
    const geo=new THREE.ExtrudeGeometry(shape,{depth:.56,bevelEnabled:false});geo.rotateX(-Math.PI/2);
    const hull=new THREE.Mesh(geo,[body,edge]);hull.position.y=-.16;hull.name='dragon-boat-hull';boat.add(hull);
    // Shaped gunwales, patterned side scales and a drum distinguish a dragon
    // boat from a generic canoe. All repeated details are instanced.
    for(const side of [-1,1]){
      const line=new THREE.Mesh(new THREE.BoxGeometry(12,.12,.13),gold);line.position.set(0,.48,side*.98);boat.add(line);
    }
    batch(boat,'dragon-boat-side-scales',gold,[-1,1].flatMap(side=>Array.from({length:22},(_,j)=>({x:(j-10.5)*.53,y:.18,z:side*1.015,w:.22,h:.22,d:.045,roll:Math.PI/4}))));
    const drum=new THREE.Mesh(new THREE.CylinderGeometry(.48,.48,.59,12),red);drum.position.set(5.6,.77,0);drum.name='dragon-boat-drum';boat.add(drum);
    const drumHead=new THREE.Mesh(new THREE.CylinderGeometry(.49,.49,.065,12),cream);drumHead.position.set(5.6,1.08,0);boat.add(drumHead);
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

// Each thin die-cut piece rotates about its actual bottom edge. Nothing
// scales or morphs, and the flat print remains below the standees.
type BoatHinge=THREE.Group & {userData:{foldSign?:number;delay?:number}};
function cutout(pts:readonly (readonly [number,number])[],face:THREE.Material,edge:THREE.Material,depth=.09){
  const geo=new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x,y])=>new THREE.Vector2(x,y))),{depth,bevelEnabled:false});
  geo.translate(0,0,-depth/2);return new THREE.Mesh(geo,[face,edge]);
}
function createPaperDragonBoat(index:number,p:typeof DRAGON_BOATS[number]){
  const boat=new THREE.Group();boat.name='ruohai-dragon-boat-'+(index+1);boat.position.set(p.x,MAIN_LAKE_WATER_Y+.055,p.z);boat.rotation.y=p.yaw;
  boat.userData.paperDragonBoat=true;
  const body=createPaperMaterial('cardstock',p.color),edge=createPaperMaterial('cutEdge',0xaa8054),gold=createPaperMaterial('cardstock',0xe0b55e),cream=createPaperMaterial('cardstock',0xf3dfad),dark=createPaperMaterial('cardstock',0x47362f);
  const hinge=(name:string,x:number,z:number,sign:number,delay:number)=>{
    const g=new THREE.Group() as BoatHinge;g.name=name;g.position.set(x,.025,z);g.userData.foldSign=sign;g.userData.delay=delay;boat.add(g);return g;
  };
  for(const side of [-1,1]){
    const h=hinge('dragon-boat-hull-hinge',0,side*.78,-side,0);
    h.add(cutout([[-8,0],[-7.5,.45],[-6.6,.72],[6.6,.72],[7.6,.48],[8,0]],body,edge));
    const scales=[];for(let j=0;j<22;j++)scales.push({x:(j-10.5)*.53,y:.29,z:0,w:.22,h:.22,d:.14,roll:Math.PI/4});
    batch(h,'printed-dragon-scales',gold,scales);
    const trim=new THREE.Mesh(new THREE.BoxGeometry(13,.075,.13),gold);trim.position.y=.63;h.add(trim);
  }
  const head=hinge('dragon-boat-head-hinge',7.1,0,1,.12);
  const silhouette=cutout([[-.65,0],[-.18,.65],[-.45,1.45],[-.12,1.78],[.27,1.38],[.8,1.33],[1.45,1.05],[1.65,.76],[1.37,.52],[.82,.6],[.48,.0]],gold,edge,.14);
  silhouette.name='dragon-boat-dragon-head';head.add(silhouette);
  for(const side of [-1,1]){const eye=new THREE.Mesh(new THREE.CircleGeometry(.105,10),dark);eye.position.set(.54,1.12,side*.084);if(side<0)eye.rotation.y=Math.PI;head.add(eye);}
  const tail=hinge('dragon-boat-tail-hinge',-7.1,0,-1,.18);
  tail.add(cutout([[-.8,0],[-1.45,1.3],[-1.45,1.65],[-.85,1.32],[.2,.45],[.65,0]],gold,edge));
  // Transverse seat cards have their own Z hinges after the hull rises.
  for(let i=0;i<12;i++){
    const g=hinge('dragon-boat-seat-hinge',(i-5.5)*.93,0,1,.16+i*.012);
    const seat=new THREE.Mesh(new THREE.BoxGeometry(.19,.08,1.32),cream);seat.position.y=.08;g.add(seat);
  }
  setPaperDragonBoatProgress(boat,0);return boat;
}
export function setPaperDragonBoatProgress(boat:THREE.Object3D,progress:number){
  for(const child of boat.children){
    const sign=child.userData.foldSign as number|undefined;if(sign===undefined)continue;
    const delay=Number(child.userData.delay??0);
    const t=Math.max(0,Math.min(1,(progress-delay)/(1-delay)));
    child.rotation.x=sign*(1-t)*Math.PI/2;
  }
}
