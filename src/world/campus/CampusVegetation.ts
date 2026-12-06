import {campusGroundHeight} from './CampusGround';
import * as THREE from 'three';
import { createPaperMaterial } from '../PaperMaterial';
import { CAMPUS_TREES } from './CampusEnvironmentData';

// Two perpendicular die-cut sheets with separate face/edge materials; printed
// leaf collages are actual shallow layers. No cones or smooth tree volumes.
function crownShape(variant:number) {
  const s=new THREE.Shape();
  const pts=variant===2?
    [[-.06,0],[-.05,.69],[-.38,.83],[-.46,.72],[-.32,.95],[-.12,.91],[0,1],[.15,.92],[.42,.96],[.31,.83],[.49,.73],[.1,.77],[.06,0]]:
    [[-.055,0],[-.06,.38],[-.32,.34],[-.46,.53],[-.38,.69],[-.45,.77],[-.24,.91],[-.1,.88],[0,1],[.21,.94],[.24,.83],[.42,.81],[.48,.61],[.35,.43],[.07,.36],[.055,0]];
  pts.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();return s;
}
export function createCampusVegetation() {
  const g=new THREE.Group();g.name='campus-vegetation';
  const edge=createPaperMaterial('cutEdge',0x526548,{roughness:1});
  const colors=[0x5d8953,0x75934d,0x3e7962];
  for(let variant=0;variant<3;variant++){
    const trees=CAMPUS_TREES.filter(t=>t.variant===variant);
    if(!trees.length)continue;
    const face=createPaperMaterial('cardstock',colors[variant]!,{roughness:1});
    const leaf=createPaperMaterial('cardstock',[0x9bb66c,0xb0bd72,0x72a580][variant]!,{roughness:1});
    const trunk=createPaperMaterial('kraft',0x9a7951,{roughness:1});
    const geo=new THREE.ExtrudeGeometry(crownShape(variant),{depth:.018,bevelEnabled:false});
    geo.translate(0,0,-.009);
    const cards=new THREE.InstancedMesh(geo,[face,edge],trees.length*2);
    const marks=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),leaf,trees.length*2*5);
    const stems=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),trunk,trees.length*2);
    const matrix=new THREE.Matrix4(),q=new THREE.Quaternion(),pos=new THREE.Vector3(),scale=new THREE.Vector3();
    const yAxis=new THREE.Vector3(0,1,0);
    trees.forEach((t,i)=>{
      for(let arm=0;arm<2;arm++){
        const yaw=t.yaw+arm*Math.PI/2,c=Math.cos(yaw),s=Math.sin(yaw),n=i*2+arm;
        q.setFromAxisAngle(yAxis,yaw);
        cards.setMatrixAt(n,matrix.compose(pos.set(t.x,campusGroundHeight(t.x,t.z),t.z),q,scale.set(t.size*.65,t.size,t.size)));
        stems.setMatrixAt(n,matrix.compose(pos.set(t.x,t.size*.17+campusGroundHeight(t.x,t.z),t.z),q,scale.set(t.size*.071,t.size*.34,t.size*.024)));
        for(let j=0;j<5;j++){
          const lx=(j%3-1)*t.size*.12,lz=t.size*.014,ly=t.size*(.53+Math.floor(j/3)*.18);
          marks.setMatrixAt(n*5+j,matrix.compose(pos.set(t.x+lx*c+lz*s,ly+campusGroundHeight(t.x,t.z),t.z-lx*s+lz*c),q,scale.set(t.size*.09,t.size*.07,t.size*.008)));
        }
      }
    });
    for(const m of [cards,marks,stems]){m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();m.castShadow=true;m.receiveShadow=true;g.add(m);}
  }
  return g;
}
