import * as THREE from 'three';
import { TEACH_LENGTH as L, TEACH_DEPTH as D, TEACH_HEIGHT as H, TEACH_PIERS, TEACH_CLEAR_HEIGHT,TEACH_PASSAGE, landmark } from '../CampusLandmarkData';
import { box, boxes, foldedPlate, place, type Box, type Palette } from './PaperBuildingKit';

export function createTeachingBuilding(parent: THREE.Group, p: Palette) {
  const l=landmark('teaching'), g=place(parent,'landmark-teaching',l.x,l.z,l.yaw);
  // Elevated continuous card body; the first-floor passages remain open at grade.
  const bottom=TEACH_CLEAR_HEIGHT, floors=4, floor=(H-bottom-0.9)/floors;
  box(g,p.ivory,0,(bottom+H)/2,0,L,H-bottom,D-1);
  box(g,p.edge,0,bottom+0.2,0,L+0.8,0.5,D+0.6);
  box(g,p.white,0,H+0.15,0,L+0.8,0.6,D+0.6);
  box(g,p.roof,0,H+0.52,0,L-3,0.2,D-3);
  const piers: Box[] = [], feet: Box[] = [], windows: Box[] = [], fins: Box[] = [], sills: Box[] = [];
  for (const {x,z} of TEACH_PIERS) {
    piers.push([x,bottom/2,z,2.1,bottom,2.1]);
    feet.push([x,0.22,z,2.4,0.44,2.4]);
  }
  boxes(g,p.ivory,piers); boxes(g,p.edge,feet);
  // Pale folded lintel and broad portal fascia mark the actual drive-through.
  const cross=TEACH_PASSAGE.z-l.z;
  for(const side of [-1,1]){
    const lintel=box(g,p.white,cross,bottom+.22,side*(D/2+.1),26,.44,.65);
    lintel.name='teaching-drive-through-lintel';
  }
  for (const side of [-1,1]) {
    for (let x=-L/2+3;x<L/2-2;x+=4) {
      for (let row=0;row<floors;row++) {
        const y=bottom+(row+0.5)*floor;
        windows.push([x,y,side*(D/2-0.3),2.9,floor-0.6,0.6]);
        sills.push([x,y-floor/2+0.15,side*(D/2+0.10),3.2,0.24,0.55]);
      }
      fins.push([x-1.7,(bottom+H)/2,side*(D/2+0.06),0.42,H-bottom,0.95]);
    }
  }
  boxes(g,p.glassLight,windows); boxes(g,p.white,fins); boxes(g,p.edge,sills);
  const lips:Box[]=[];
  for(const side of [-1,1])for(let row=0;row<=floors;row++)
    lips.push([0,bottom+row*floor,side*(D/2+.48),L,.18,.5]);
  boxes(g,p.white,lips);
  for (const x of [-L/2+0.9,L/2-0.9]) box(g,p.white,x,(bottom+H)/2,0,1.8,H-bottom,D+0.6);
  // Six teaching sections, five coloured egg-shaped cardstock appliques, east face.
  // Local -Z maps to world +X. Reverse the plate around Y to face east.
  const accents=[p.blue,p.yellow,p.red,p.yellow,p.blue];
  for (let i=0;i<5;i++) {
    const x=(i-2)*L/6, egg=new THREE.Shape();
    egg.absellipse(0,0,7.6,6.5,0,Math.PI*2,false,(i-2)*0.12);
    const badge=foldedPlate(g,egg,accents[i]!,p.edge,x,bottom+6.6,-D/2-0.9,0.85);
    badge.rotation.y=Math.PI;
    badge.position.z=-D/2-0.4;
    // Dark recessed vertical slits, not photographic details.
    box(g,p.shadow,x-0.8,bottom+6.6,-D/2-1.0,0.6,4.3,0.2);
    box(g,p.shadow,x+0.9,bottom+6.6,-D/2-1.0,0.4,3.4,0.2);
  }
}
