import { TOUR_ROADS, TOUR_ROAD_WIDTH, TOUR_TOP_SPEED, withinTourBounds, insideRoundabout } from './CampusTourData';
import { CAMPUS_BLOCKS, CAMPUS_TREES, HILLS, LAKES, BASKETBALL_TERRACE, BASKETBALL_APRON, SPORTS_FIELD, SPORTS_APRON, shoreLine, insidePatch } from './CampusEnvironmentData';
import { LANDMARK_FOOTPRINTS } from './CampusLandmarkData';
import { stepVehicle, type ControlState, type VehicleState } from '../../vehicle/Vehicle';
import type { CarSpec } from '../../vehicle/carData';

const CELL=40;
type Test=(x:number,z:number)=>boolean;
class Grid {
  private cells=new Map<string,Test[]>();
  add(x0:number,z0:number,x1:number,z1:number,test:Test){
    for(let x=Math.floor(x0/CELL);x<=Math.floor(x1/CELL);x++)for(let z=Math.floor(z0/CELL);z<=Math.floor(z1/CELL);z++){
      const key=x+','+z, bucket=this.cells.get(key);
      if(bucket)bucket.push(test);else this.cells.set(key,[test]);
    }
  }
  hit(x:number,z:number){const bucket=this.cells.get(Math.floor(x/CELL)+','+Math.floor(z/CELL));return bucket?.some(test=>test(x,z))??false;}
}
const roads=new Grid(),solid=new Grid();
const r=TOUR_ROAD_WIDTH*.44;
for(const road of TOUR_ROADS)for(let i=1;i<road.length;i++){
  const [ax,az]=road[i-1]!,[bx,bz]=road[i]!,dx=bx-ax,dz=bz-az,len=dx*dx+dz*dz;
  roads.add(Math.min(ax,bx)-r,Math.min(az,bz)-r,Math.max(ax,bx)+r,Math.max(az,bz)+r,(x,z)=>{
    const t=len?Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/len)):0;
    return (x-ax-t*dx)**2+(z-az-t*dz)**2<=r*r;
  });
}
function rectangle(x:number,z:number,w:number,d:number,yaw:number){
  const c=Math.cos(yaw),s=Math.sin(yaw),radius=Math.hypot(w,d);
  solid.add(x-radius,z-radius,x+radius,z+radius,(px,pz)=>{
    const dx=px-x,dz=pz-z;
    return Math.abs(dx*c-dz*s)<=w && Math.abs(dx*s+dz*c)<=d;
  });
}
for(const b of LANDMARK_FOOTPRINTS)rectangle(b.x,b.z,b.width/2+1.7,b.depth/2+1.7,b.yaw);
for(const b of CAMPUS_BLOCKS)rectangle(b.x,b.z,b.width/2+2.7,b.depth/2+2.7,b.yaw);
rectangle(SPORTS_FIELD.x,SPORTS_FIELD.z,SPORTS_FIELD.width/2+SPORTS_APRON.x+1.7,SPORTS_FIELD.depth/2+SPORTS_APRON.z+1.7,0);
rectangle(BASKETBALL_TERRACE.x,BASKETBALL_TERRACE.z,BASKETBALL_TERRACE.rx+BASKETBALL_APRON.x+1.7,BASKETBALL_TERRACE.rz+BASKETBALL_APRON.z+1.7,0);
for(const p of [...HILLS,...LAKES]){
  const rx=p.rx+1.7,rz=p.rz+1.7;
  solid.add(p.x-rx,p.z-rz,p.x+rx,p.z+rz,(x,z)=>insidePatch(p,x,z,1.7));
}
for(const t of CAMPUS_TREES){
  const r=1.65;solid.add(t.x-r,t.z-r,t.x+r,t.z+r,(x,z)=>(x-t.x)**2+(z-t.z)**2<r*r);
}
export function onTourRoad(x:number,z:number){return roads.hit(x,z);}
export function canTourDrive(x:number,z:number){return withinTourBounds(x,z)&&x<shoreLine(z)-1.7&&!insideRoundabout(x,z,1.7)&&!solid.hit(x,z);}
export const TOUR_FIXED=1/120;
export function advanceTour(state:VehicleState,input:ControlState,spec:CarSpec,gear:number,dt=TOUR_FIXED){
  // Preserve the real car's steering speed ratio. Limit propulsion separately.
  const cap=TOUR_TOP_SPEED/3.6;
  const throttle=gear<0?input.throttle:input.throttle*Math.max(0,Math.min(1,(cap-state.speed)/1.2));
  const next=stepVehicle(state,{...input,throttle},spec,dt,{
    lateralOffset:onTourRoad(state.x,state.z)?0:TOUR_ROAD_WIDTH,
    halfWidth:r,gear:gear<0?-1:undefined
  });
  if(next.speed>cap)next.speed=cap;
  if(canTourDrive(next.x,next.z))return next;
  // Slide along a free axis rather than repeatedly stopping against a corner.
  if(canTourDrive(next.x,state.z))return {...next,z:state.z,speed:next.speed*.72,lateralSpeed:0};
  if(canTourDrive(state.x,next.z))return {...next,x:state.x,speed:next.speed*.72,lateralSpeed:0};
  return {...next,x:state.x,z:state.z,speed:0,lateralSpeed:0,yawRate:0};
}
export function interpolateTour(a:VehicleState,b:VehicleState,t:number):VehicleState{
  t=Math.max(0,Math.min(1,t));const lerp=(x:number,y:number)=>x+(y-x)*t;
  const yaw=a.yaw+Math.atan2(Math.sin(b.yaw-a.yaw),Math.cos(b.yaw-a.yaw))*t;
  return {...b,x:lerp(a.x,b.x),z:lerp(a.z,b.z),yaw,speed:lerp(a.speed,b.speed),steering:lerp(a.steering,b.steering)};
}
