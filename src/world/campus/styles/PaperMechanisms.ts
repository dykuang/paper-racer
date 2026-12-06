import * as THREE from 'three';
import type {PiecePlan,ShapeKind} from './StorybookPlan';
import type {ArtKind} from './PrintedArt';
export const FOLD_FLAT=-Math.PI/2;
export const foldAngle=(progress:number)=>progress===1?0:FOLD_FLAT*(1-progress);
export type Panel={shape:ShapeKind;art:ArtKind;matrix:THREE.Matrix4};
const transform=(x:number,y:number,z:number,rx=0,ry=0,sx=1,sy=1,sz=1)=>{
  const m=new THREE.Matrix4();return m.compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,0,'YXZ')),new THREE.Vector3(sx,sy,sz));
};
const mul=(...m:THREE.Matrix4[])=>m.reduce((a,b)=>a.multiply(b),new THREE.Matrix4());
// Upright authorship: local X along the crease, Y away from it. The same
// progress controls every descendant. Scale is constant card dimensions.
export function paperPanels(p:PiecePlan,progress:number):Panel[]{
  const a=foldAngle(progress),settle=Math.min(1,Math.max(0,progress)),t=Math.min(.24,Math.max(.07,p.h*.015)),out:Panel[]=[];
  const root=transform(p.x,0,p.z,0,p.yaw);
  const base=p.base*Math.sin(settle*Math.PI/2);
  const emit=(m:THREE.Matrix4,w:number,h:number,shape:ShapeKind,art:ArtKind,thick=t)=>{
    out.push({shape,art,matrix:mul(root,m,transform(0,0,0,0,0,w,h,thick))});
  };
  if(p.kind==='flap'||p.kind==='cross'){
    const hinge=transform(0,base+.04,0,a);
    emit(hinge,p.w,p.h,p.shape??'rect',p.art,p.d);
    if(p.kind==='cross'){
      // Two rigid halves share the parent spring. Hinge on central vertical slot;
      // offset from the main face by half the stock thickness.
      const shape=p.shape==='pine'?'pine':p.shape==='hedge'?'hedge':'tree';
      for(const s of [-1,1]){
        const side=mul(hinge,transform(0,0,-s*p.d*.51,0,Math.PI/2*settle));
        emit(side,p.w,p.h,(shape+(s<0?'-left':'-right')) as ShapeKind,p.art,p.d*.8);
      }
    }return out;
  }
  const wall=(x:number,z:number,yaw:number,w:number,h:number,roofDepth:number)=>{
    const pivot=mul(transform(x,base+.035,z,0,yaw),transform(0,0,0,a));
    emit(pivot,w,h,'rect',p.art);
    if(roofDepth>0){
      const roof=mul(pivot,transform(0,h,0,-Math.PI/2*settle));
      emit(roof,w+.22,roofDepth,'rect','roof');
    }
  };
  if(p.kind==='polygon'&&p.points){
    const pts=p.points;
    // Fan-fold roof: each edge is a ground hinge, roof wedges follow its top.
    // Concave silhouettes use short, independent wall cards and a smaller deck.
    pts.forEach((q,i)=>{
      const r=pts[(i+1)%pts.length]!,x=q[0]*p.w,z=q[1]*p.d,u=r[0]*p.w,v=r[1]*p.d;
      wall((x+u)/2,(z+v)/2,Math.atan2(v-z,x-u),Math.hypot(u-x,v-z),p.h,0);
    });
    pts.forEach((q,i)=>{
      const r=pts[(i+1)%pts.length]!,x=q[0]*p.w,z=q[1]*p.d,u=r[0]*p.w,v=r[1]*p.d;
      const mx=(x+u)/2,mz=(z+v)/2,yaw=Math.atan2(v-z,x-u),w=Math.hypot(u-x,v-z);
      const cx=-mx*Math.cos(yaw)+mz*Math.sin(yaw),depth=mx*Math.sin(yaw)+mz*Math.cos(yaw);
      if(depth<=.02)return;
      const pivot=mul(transform(mx,base+.035,mz,0,yaw),transform(0,0,0,a),transform(0,p.h,0,-Math.PI/2*settle));
      const card=new THREE.Matrix4().set(w,cx,0,0,0,depth,0,0,0,0,t,0,0,0,0,1);
      out.push({shape:'triangle',art:'roof',matrix:mul(root,pivot,card)});
    });
    return out;
  }
  wall(0,p.d/2,0,p.w,p.h,p.d);
  wall(0,-p.d/2,Math.PI,p.w,p.h,0);
  // Return walls hinge independently at the page edge and share the same progress.
  wall(-p.w/2,0,-Math.PI/2,p.d,p.h,0);
  wall(p.w/2,0,Math.PI/2,p.d,p.h,0);
  return out;
}
