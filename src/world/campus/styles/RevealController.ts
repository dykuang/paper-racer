export type RevealState='flat'|'unfolding'|'open';
export type RevealBounds={minX:number;maxX:number;minZ:number;maxZ:number};
export type RevealCell=RevealBounds&{id:string;age:number;state:RevealState;extent?:RevealBounds};
export const CELL_SIZE=72;
export function hingeProgress(age:number,delay=0,duration=.26):number{
  const t=age-delay;
  if(t<=0)return 0;
  if(t<duration)return 1-Math.pow(1-t/duration,3);
  const q=t-duration;
  if(q>=.72)return 1;
  return 1+.12*Math.exp(-7*q)*Math.sin(q*2*Math.PI*5);
}
export function cellDistance(c:RevealCell,x:number,z:number){
  const e=c.extent??c;return Math.hypot(Math.max(e.minX-x,0,x-e.maxX),Math.max(e.minZ-z,0,z-e.maxZ));
}
export class RevealController{
  private active=new Set<RevealCell>();
  constructor(readonly cells:readonly RevealCell[],private readonly reducedMotion=false){}
  update(x:number,z:number,yaw:number,dt:number,speed=0){
    if(dt<=0)return {changed:false,groundChanged:false};
    let groundChanged=false;
    const forward=Math.sign(speed||1)*28,px=x-Math.sin(yaw)*forward,pz=z-Math.cos(yaw)*forward;
    for(const c of this.cells){
      if(c.state!=='flat')continue;
      if(Math.min(cellDistance(c,x,z),cellDistance(c,px,pz))<=80){
        groundChanged=true;
        c.state=this.reducedMotion?'open':'unfolding';c.age=this.reducedMotion?2:0;
        if(c.state==='unfolding')this.active.add(c);
      }
    }
    const changed=groundChanged||this.active.size>0;
    for(const c of this.active){c.age+=Math.max(0,dt);if(c.age>=1.5){c.age=1.5;c.state='open';this.active.delete(c);}}
    return {changed,groundChanged};
  }
  reset(){this.active.clear();for(const c of this.cells){c.age=0;c.state='flat';}}
}
