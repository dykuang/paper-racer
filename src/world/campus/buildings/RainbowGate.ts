import * as THREE from 'three';
import { GATE_SPAN, GATE_RISE, GATE_FEET, landmark } from '../CampusLandmarkData';
import { box, foldedPlate, place, type Palette } from './PaperBuildingKit';

export function createRainbowGate(parent: THREE.Group, p: Palette) {
  const l=landmark('rainbow'), g=place(parent,'landmark-rainbow',l.x,l.z,l.yaw);
  const half=GATE_SPAN/2;
  const y=(x:number)=>0.8+GATE_RISE*(1-(x/half)**2);
  const band=new THREE.Shape();
  band.moveTo(-half,y(-half));
  for(let i=1;i<=32;i++){const x=-half+i*GATE_SPAN/32;band.lineTo(x,y(x));}
  for(let i=32;i>=0;i--){const x=-half+i*GATE_SPAN/32;band.lineTo(x,Math.max(0.3,y(x)-1.6));}
  band.closePath();
  foldedPlate(g,band,p.blue,p.edge,0,0,0,3.1);
  // A thin lighter rim is a separate laminated cardstock layer.
  const rim=new THREE.Shape();
  rim.moveTo(-half,y(-half));
  for(let i=1;i<=32;i++){const x=-half+i*GATE_SPAN/32;rim.lineTo(x,y(x));}
  for(let i=32;i>=0;i--){const x=-half+i*GATE_SPAN/32;rim.lineTo(x,y(x)-0.24);}
  rim.closePath();
  foldedPlate(g,rim,p.glassLight,p.blue,0,0,1.65,0.2);
  for(const x of GATE_FEET) box(g,p.stone,x,0.4,0,3.5,0.8,5);
  for(const x of [-17,17]) {
    const a=new THREE.Vector3(x,0.7,0), endX=x+Math.sign(x)*4;
    const b=new THREE.Vector3(endX,y(endX)+2.6,0);
    const d=b.clone().sub(a);
    const pole=box(g,p.orange,(a.x+b.x)/2,(a.y+b.y)/2,0,1.0,d.length(),1.0);
    pole.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());
  }
}
