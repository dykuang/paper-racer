import * as THREE from 'three';
import { CAMPUS_BLOCKS } from '../CampusEnvironmentData';
import { box, boxes, foldedRoof, place, type Box, type Palette } from './PaperBuildingKit';

function wing(g:THREE.Group,p:Palette,x:number,z:number,w:number,d:number,h:number,red:boolean) {
  box(g,p.edge,x,.32,z,w+.8,.64,d+.8);
  box(g,red?p.red:p.ivory,x,(h+.64)/2,z,w,h-.64,d);
  const windows:Box[]=[],frames:Box[]=[],lintels:Box[]=[];
  const rows=Math.max(3,Math.floor(h/3.5)),cols=Math.max(3,Math.floor(w/3.2));
  for(const side of [-1,1])for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
    const xx=x-w/2+(col+.5)*w/cols, yy=1.2+(row+.5)*(h-2)/rows,zz=z+side*(d/2+.13);
    frames.push([xx,yy,zz,1.9,2.15,.32]);
    windows.push([xx,yy,zz+side*.20,1.36,1.65,.18]);
    lintels.push([xx,yy-1.05,zz+side*.25,2.05,.22,.55]);
  }
  boxes(g,p.white,frames);boxes(g,p.glass,windows);boxes(g,p.edge,lintels);
  box(g,p.white,x,h-.15,z,w+.4,.38,d+.4);
  foldedRoof(g,p,x,h,z,w+.8,d+.8,red?Math.min(4,d*.23):1.5);
}
export function createCampusDistricts(p:Palette) {
  const g=new THREE.Group();g.name='campus-districts';
  for(const b of CAMPUS_BLOCKS){
    const root=place(g,b.id,b.x,b.z,b.yaw);root.userData.district=b.district;
    if(b.kind==='haiqin'){
      // U-shaped red-wall courtyard, green folded roofs, white pilasters.
      const w=b.width,d=b.depth,h=b.height;
      wing(root,p,0,-d*.34,w,d*.30,h,true);
      for(const side of [-1,1]){
        wing(root,p,side*w*.34,d*.12,w*.29,d*.57,h-2,true);
        for(let i=0;i<3;i++) box(root,p.white,side*w*.34+(i-1)*w*.085,2.2,d*.405,.55,4.4,.65);
      }
      box(root,p.stone,0,.14,d*.03,w*.34,.28,d*.43);
    }else{
      wing(root,p,0,0,b.width,b.depth,b.height,false);
      for(const side of [-1,1])box(root,p.red,side*(b.width/2-1.3),b.height/2,0,1.7,b.height,b.depth+.3);
      box(root,p.glassLight,0,1.9,b.depth/2+.2,3.2,3.2,.7);
    }
  }
  return g;
}
