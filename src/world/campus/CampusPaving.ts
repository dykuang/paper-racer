import * as THREE from 'three';
import {campusGroundHeight,reliefOverlaps} from './CampusGround';
import { TOUR_ROADS,TOUR_ROAD_WIDTH,ROUNDABOUT,NORTH_GATE,NORTHEAST_GATE } from './CampusTourData';
import { createPaperMaterial } from '../PaperMaterial';

// Printed interlocking grey/ochre pavers with staggered seams. Texture is
// original procedural art, repeating in world space across every intersection.
export function pavingPixels(size=128){
  const data=new Uint8Array(size*size*4);
  const step=size/8;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const row=Math.floor(y/step),xx=(x+(row%2)*step/2)%size,col=Math.floor(xx/step);
    const u=xx%step,v=y%step,seam=u<1||v<1;
    const hash=((Math.imul(row+5,73856093)^Math.imul(col+11,19349663))>>>0)%23;
    const grain=((Math.imul(x+1,374761393)^Math.imul(y+7,668265263))>>>0)%7;
    const base=seam?150:202+hash-grain;
    const i=(y*size+x)*4;data[i]=base;data[i+1]=base-3;data[i+2]=base-10;data[i+3]=255;
  }return data;
}
export function createPavingMaterial(){
  const t=new THREE.DataTexture(pavingPixels(),128,128);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;
  t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;
  return new THREE.MeshStandardMaterial({color:0xffffff,map:t,roughness:1,side:THREE.DoubleSide});
}
function ribbon(radius:number,y:number){
  const pos:number[]=[],uv:number[]=[];
  const tri=(a:number[],b:number[],c:number[])=>{
    for(const p of [a,b,c]){pos.push(p[0]!,p[1]!+campusGroundHeight(p[0]!,p[2]!),p[2]!);uv.push(p[0]!/3.2,p[2]!/3.2);}
  };
  for(const road of TOUR_ROADS)for(let i=1;i<road.length;i++){
    const a=road[i-1]!,b=road[i]!,dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
    if(len<.001)continue;
    const ox=-dz/len*radius,oz=dx/len*radius;
    const n=reliefOverlaps(Math.min(a[0],b[0])-radius,Math.min(a[1],b[1])-radius,Math.max(a[0],b[0])+radius,Math.max(a[1],b[1])+radius)?Math.ceil(len/2):1;
    for(let j=0;j<n;j++){
      const ax=a[0]+dx*j/n,az=a[1]+dz*j/n,bx=a[0]+dx*(j+1)/n,bz=a[1]+dz*(j+1)/n;
      const p=[ax+ox,y,az+oz],q=[ax-ox,y,az-oz],s=[bx+ox,y,bz+oz],t=[bx-ox,y,bz-oz];
      tri(p,s,q);tri(q,s,t);
    }
  }
  for(const [x,z] of TOUR_ROADS.flat())for(let i=0;i<16;i++){
    const a=i*Math.PI/8,b=(i+1)*Math.PI/8;
    tri([x,y,z],[x+Math.cos(b)*radius,y,z+Math.sin(b)*radius],[x+Math.cos(a)*radius,y,z+Math.sin(a)*radius]);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();return g;
}
export function createTourPaving(){
  const group=new THREE.Group();group.name='campus-road-network';
  const r=TOUR_ROAD_WIDTH*.44;
  // Layered cardstock curbs and broad pedestrian margins, then continuous paving.
  const curb=new THREE.Mesh(ribbon(r+1.2,.005),createPaperMaterial('cardstock',0xd6c7ae,{side:THREE.DoubleSide}));
  curb.name='campus-paving-curbs';curb.receiveShadow=true;group.add(curb);
  const road=new THREE.Mesh(ribbon(r,.014),createPavingMaterial());
  road.name='campus-block-paving';road.receiveShadow=true;group.add(road);
  const {x,z,island}=ROUNDABOUT;
  const rim=new THREE.Mesh(new THREE.CylinderGeometry(island,island,.26,48),createPaperMaterial('cutEdge',0xd3c2a2));
  rim.position.set(x,.14,z);rim.name='teaching-roundabout-island';group.add(rim);
  const lawn=new THREE.Mesh(new THREE.CylinderGeometry(island-.55,island-.55,.08,48),createPaperMaterial('landscape',0x819b65));
  lawn.position.set(x,.31,z);group.add(lawn);
  const ring=new THREE.Mesh(new THREE.RingGeometry(island-.8,island-.5,48),createPaperMaterial('cardstock',0xe8deca,{side:THREE.DoubleSide}));
  ring.rotation.x=-Math.PI/2;ring.position.set(x,.355,z);group.add(ring);
  const flower=new THREE.Mesh(new THREE.CylinderGeometry(2.2,2.7,.38,12),createPaperMaterial('cardstock',0x9d6650));
  flower.position.set(x,.45,z);group.add(flower);
  // Four zebra crossings at the cardinal approaches; one draw call.
  const marks=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),createPaperMaterial('cardstock',0xf4ebd6),28);
  const q=new THREE.Object3D();
  for(let side=0;side<4;side++)for(let i=0;i<7;i++){
    const a=side*Math.PI/2,along=ROUNDABOUT.radius+9,across=(i-3)*1.45;
    q.position.set(x+along*Math.cos(a)-across*Math.sin(a),.025,z+along*Math.sin(a)+across*Math.cos(a));
    q.position.y+=campusGroundHeight(q.position.x,q.position.z);q.rotation.y=-a;q.scale.set(2.6,.012,.68);q.updateMatrix();marks.setMatrixAt(side*7+i,q.matrix);
  }
  marks.instanceMatrix.needsUpdate=true;marks.computeBoundingSphere();group.add(marks);
  const gate=new THREE.Mesh(new THREE.BoxGeometry(29,1.4,1.25),createPaperMaterial('cardstock',0xe8dcc4));
  gate.position.set(NORTH_GATE.x,7.0,NORTH_GATE.z);gate.name='north-gate-overhead';group.add(gate);
  const ne=new THREE.Mesh(new THREE.BoxGeometry(29,1.4,1.25),createPaperMaterial('cardstock',0xe8dcc4));
  ne.position.set(NORTHEAST_GATE.x,7,NORTHEAST_GATE.z);ne.rotation.y=NORTHEAST_GATE.yaw;ne.name='northeast-gate-overhead';group.add(ne);
  return group;
}
