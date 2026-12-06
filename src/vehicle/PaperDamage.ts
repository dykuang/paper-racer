import * as THREE from 'three';
import type { CarModel } from './CarModel';
type Dent={front:number;rear:number;left:number;right:number};
type Part={mesh:THREE.Mesh;original:Float32Array;matrix:THREE.Matrix4;inverse:THREE.Matrix4};
const cache=new WeakMap<CarModel,PaperDamage>();
export class PaperDamage{
  private readonly dents:Dent={front:0,rear:0,left:0,right:0};
  private parts?:Part[];
  constructor(private readonly car:CarModel){}
  get amount():number{return Math.max(...Object.values(this.dents));}
  /** Directional, cumulative and bounded. Collision shape and wheels remain intact. */
  impact(speed:number,side:number,front:number):void{
    if(speed<4)return;
    const amount=Math.min(.38,(speed-3)/32),axis=Math.max(.01,Math.abs(side)+Math.abs(front));
    const add=(key:keyof Dent,v:number)=>this.dents[key]=Math.min(1,this.dents[key]+v);
    add(front>=0?'front':'rear',amount*Math.abs(front)/axis);
    add(side>=0?'right':'left',amount*Math.abs(side)/axis);
    if(!this.parts){
      this.parts=[];
      for(const obj of this.car.root.children){
        if(!(obj instanceof THREE.Mesh)||! /^(body|hood-origami-fold|rear-origami-fold|exposed-paper-edge|hood-livery|rear-livery|front-splitter|front-intake|rear-diffuser|rear-wing|wing-paper-core|side-skirt|kart-bumper|headlight-housing|headlight-lens|tail-lens)$/.test(obj.name))continue;
        obj.updateMatrix();
        const a=obj.geometry.getAttribute('position');
        this.parts.push({mesh:obj,original:Float32Array.from(a.array),matrix:obj.matrix.clone(),inverse:obj.matrix.clone().invert()});
      }
    }
    const v=new THREE.Vector3();
    for(const part of this.parts){
      const attr=part.mesh.geometry.getAttribute('position');
      for(let i=0;i<attr.count;i++){
        v.fromArray(part.original,i*3).applyMatrix4(part.matrix);
        const frontWeight=THREE.MathUtils.clamp((-v.z-.55)/1.35,0,1),rearWeight=THREE.MathUtils.clamp((v.z-.55)/1.35,0,1);
        const leftWeight=THREE.MathUtils.clamp((-v.x-.30)/.65,0,1),rightWeight=THREE.MathUtils.clamp((v.x-.30)/.65,0,1);
        const f=this.dents.front*frontWeight,r=this.dents.rear*rearWeight,l=this.dents.left*leftWeight,rt=this.dents.right*rightWeight;
        v.z+=.32*(f-r);v.x+=.16*(l-rt);
        v.y+=.22*(f+r)*(1+Math.abs(v.x)*.4)-.13*(l+rt)+.08*Math.sin(v.z*8)*(l+rt);
        v.applyMatrix4(part.inverse);attr.setXYZ(i,v.x,v.y,v.z);
      }
      attr.needsUpdate=true;part.mesh.geometry.computeVertexNormals();part.mesh.geometry.computeBoundingSphere();part.mesh.geometry.computeBoundingBox();
    }
  }
}
export function paperDamage(car:CarModel):PaperDamage{
  let d=cache.get(car);if(!d){d=new PaperDamage(car);cache.set(car,d);}return d;
}
export function damageAt(car:CarModel,speed:number,x:number,z:number):void{
  const yaw=car.root.rotation.y,dx=x-car.root.position.x,dz=z-car.root.position.z;
  paperDamage(car).impact(speed,dx*Math.cos(yaw)-dz*Math.sin(yaw),-dx*Math.sin(yaw)-dz*Math.cos(yaw));
}
