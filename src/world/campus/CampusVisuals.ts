import * as THREE from 'three';
import { CAMPUS_BLOCKS,CAMPUS_TREES,HILLS } from './CampusEnvironmentData';
import { LANDMARK_FOOTPRINTS } from './CampusLandmarkData';
import type { ShadowQuality } from '../PaperLighting';

// Low-cost warm paper shadow: one shared radial texture and instanced projected
// silhouettes. Static shadows require no per-frame shadow-map render.
export function createTourShadows(quality:ShadowQuality){
  const size=64,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const r=Math.hypot((x+.5)/size*2-1,(y+.5)/size*2-1),i=(y*size+x)*4;
    data[i]=data[i+1]=data[i+2]=255;data[i+3]=Math.round(255*Math.max(0,1-r)**1.5);
  }
  const texture=new THREE.DataTexture(data,size,size);texture.needsUpdate=true;
  texture.magFilter=texture.minFilter=THREE.LinearFilter;
  const group=new THREE.Group();group.name='campus-paper-shadows';
  const material=new THREE.MeshBasicMaterial({map:texture,color:0x5b6941,transparent:true,opacity:.42,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  const footprints=[...CAMPUS_BLOCKS.map(b=>({x:b.x,z:b.z,w:b.width,d:b.depth,h:b.height,yaw:b.yaw})),
    ...LANDMARK_FOOTPRINTS.map(b=>({x:b.x,z:b.z,w:b.width,d:b.depth,h:8,yaw:b.yaw})),
    ...HILLS.map(b=>({x:b.x,z:b.z,w:b.rx*2,d:b.rz*2,h:b.height*.4,yaw:0})),
    ...CAMPUS_TREES.map(t=>({x:t.x,z:t.z,w:t.size*.7,d:t.size*.65,h:t.size,yaw:t.yaw}))];
  if(quality!=='low'){
    const mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),material,footprints.length);
    const dummy=new THREE.Object3D();
    footprints.forEach((f,i)=>{
      dummy.position.set(f.x+f.h*.30,.019,f.z-f.h*.22);
      dummy.rotation.set(-Math.PI/2,0,f.yaw);
      dummy.scale.set(f.w*1.6+f.h*.55,f.d*1.6+f.h*.4,1);
      dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();group.add(mesh);
  }else material.dispose();
  const car=new THREE.Mesh(new THREE.PlaneGeometry(3.4,5.4),new THREE.MeshBasicMaterial({map:texture,color:0x515a38,transparent:true,opacity:.65,depthWrite:false}));
  car.rotation.x=-Math.PI/2;car.position.y=.023;
  return {group,car};
}

// Fold-up illusion: ground anchored architecture rises in staggered waves.
// Thin cutouts (arch/statue) rotate about a real base hinge; thick buildings
// grow from the page with a shallow hinge angle instead of intersecting roads.
type Piece={object:THREE.Object3D;angle:number;delay:number;hinge:boolean};
export function popProgress(time:number,delay:number){
  const t=Math.max(0,Math.min(1,(time-delay)/.82));
  return t===1?1:1-Math.exp(-6*t)*Math.cos(9*t);
}
export class CampusReveal {
  private pieces:Piece[]=[];
  private time=0;
  active=false;
  constructor(world:THREE.Group){
    const landmarks=world.getObjectByName('campus-landmarks');
    const districts=world.getObjectByName('campus-districts');
    const objects=[...(landmarks?.children.filter(o=>o!==districts)??[]),...(districts?.children??[])];
    objects.sort((a,b)=>a.position.x-b.position.x);
    objects.forEach((object,i)=>{
      const haiqin=object.name.startsWith('haiqin-');
      const book=object.name==='landmark-library'||object.name==='landmark-administration'||object.name==='book-ground-connector';
      const delay=haiqin?.06+(Number(object.name.split('-').pop())||1)*.09:book?1.68:object.name==='landmark-rainbow'?1.85:2.1+Math.min(.55,i*.02);
      this.pieces.push({object,angle:object.rotation.x,delay,hinge:object.name==='landmark-rainbow'||object.name.startsWith('statue-')});
    });
    const vegetation=world.getObjectByName('campus-vegetation');
    if(vegetation)this.pieces.push({object:vegetation,angle:0,delay:2.3,hinge:false});
  }
  replay(){this.time=0;this.active=true;this.apply();}
  finish(){this.active=false;for(const p of this.pieces){p.object.rotation.x=p.angle;p.object.scale.y=1;}}
  update(dt:number){if(!this.active)return;this.time+=Math.max(0,dt);if(this.time>=3.55){this.finish();return;}this.apply();}
  private apply(){for(const p of this.pieces){const v=popProgress(this.time,p.delay);
    p.object.rotation.x=p.angle-(1-v)*(p.hinge?Math.PI/2:.16);
    p.object.scale.y=p.hinge?1:Math.max(.018,v);
  }}
}

// Campus-only group culling with hysteresis; preserve full map in overview.
export class CampusVisibility {
  private entries:{object:THREE.Object3D;box:THREE.Box3}[]=[];
  constructor(world:THREE.Group){
    world.updateMatrixWorld(true);
    const landmark=world.getObjectByName('campus-landmarks'),district=world.getObjectByName('campus-districts');
    for(const object of [...(landmark?.children.filter(o=>o!==district)??[]),...(district?.children??[])]){
      this.entries.push({object,box:new THREE.Box3().setFromObject(object)});
    }
  }
  update(driving:boolean,camera:THREE.Vector3){
    for(const e of this.entries)e.object.visible=!driving||e.box.distanceToPoint(camera)<(e.object.visible?260:230);
  }
}
