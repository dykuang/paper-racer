import * as THREE from 'three';
import { BOOK_WING_WIDTH as W, BOOK_WING_DEPTH as D, BOOK_HEIGHT as H, BOOK_CONNECTOR, landmark } from '../CampusLandmarkData';
import { box, boxes, place, type Box, type Palette } from './PaperBuildingKit';

export function createBookBuildings(parent: THREE.Group, p: Palette) {
  // 13 horizontal bands, recessed teal cards, light cut edges and two angled
  // white end walls reproduce the opened-book silhouette without glass shaders.
  for (const id of ['library','administration'] as const) {
    const l = landmark(id), g = place(parent, 'landmark-'+id, l.x,l.z,l.yaw);
    box(g,p.edge,0,0.45,0,W+1.4,0.9,D+1.4);
    box(g,p.ivory,0,2.3,0,W,2.8,D);
    box(g,p.shadow,0,(H+3.7)/2,0,W-2,H-3.7,D-1.2);
    const glass: Box[] = [], light: Box[] = [], bands: Box[] = [], trim: Box[] = [];
    const floor = (H-4.5)/13;
    for (let i=0;i<13;i++) {
      const y = 3.9 + floor*(i+0.5);
      for (const side of [-1,1]) {
        for (let j=0;j<10;j++) {
          const x = -W/2+2.1+(j+0.5)*(W-4.2)/10;
          ( (i+j)%4===0 ? light : glass).push([x,y,side*(D/2-0.28),(W-4.2)/10-0.28,floor-0.65,0.7]);
        }
        bands.push([0,y+floor/2-0.12,side*(D/2+0.04),W,0.38,1.05]);
        trim.push([0,y+floor/2+0.10,side*(D/2+0.04),W,0.12,1.1]);
      }
    }
    boxes(g,p.glass,glass); boxes(g,p.glassLight,light); boxes(g,p.edge,bands); boxes(g,p.white,trim);
    // Vertical paper mullions and setback strips make the windows layered relief,
    // instead of flat painted glass. Shared instancing keeps draw calls bounded.
    const mullions: Box[] = [];
    for (const side of [-1,1]) for(let j=0;j<=10;j++){
      const x=-W/2+2.1+j*(W-4.2)/10;
      mullions.push([x,(H+3.7)/2,side*(D/2+.19),.22,H-4.1,.35]);
    }
    boxes(g,p.white,mullions);
    for (const side of [-1,1]) {
      box(g,p.ivory,side*(W/2-0.65),H/2,0,1.3,H,D+0.65);
      box(g,p.white,side*(W/2-1.45),H/2,D/2+0.17,1.15,H,0.65);
    }
    box(g,p.edge,0,H+0.12,0,W+1.1,0.6,D+1.1);
    box(g,p.white,0,H+0.62,0,W+1.3,0.4,D+1.3);
    box(g,p.roof,0,H+0.86,0,W-3,0.22,D-3);
    box(g,p.orange,id==='library'?-6:6,H+1.65,-2,8,1.5,7);
    const doors: Box[] = [];
    for (let i=0;i<6;i++) doors.push([-8+i*3.2,2.1,D/2+0.15,2.7,2.5,0.45]);
    boxes(g,p.glass,doors);
  }
  const f = BOOK_CONNECTOR;
  const g = place(parent,'book-ground-connector',f.x,f.z,f.yaw);
  box(g,p.edge,0,0.45,0,f.width,0.9,f.depth);
  box(g,p.ivory,0,2.2,0,f.width,3.5,f.depth);
  box(g,p.white,0,4.1,0,f.width,0.6,f.depth);
}
