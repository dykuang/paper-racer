import { CAMPUS_ROADS, CAMPUS_EDGES, campusRoadDistance } from '../CampusRoutes';

export const TOUR_ROAD_WIDTH = 14;
export const TOUR_TOP_SPEED = 36; // km/h, independent of race tuning
export const TOUR_PADDING = 50;
type Point=[number,number];
// The teaching-building junction on the east approach of Yixian Avenue.
// Insert a real two-way roundabout into the tour only, keeping the race graph stable.
const avenueIndex=CAMPUS_EDGES.findIndex(([a,b])=>a===7&&b===8);
const avenue=CAMPUS_ROADS[avenueIndex]!;
const a=avenue[0]!,b=avenue[1]!;
const ux=(b[0]-a[0])/Math.hypot(b[0]-a[0],b[1]-a[1]),uz=(b[1]-a[1])/Math.hypot(b[0]-a[0],b[1]-a[1]);
export const ROUNDABOUT={x:a[0]+ux*53,z:a[1]+uz*53,radius:15,island:7.5};
const entry:Point=[ROUNDABOUT.x-ux*ROUNDABOUT.radius,ROUNDABOUT.z-uz*ROUNDABOUT.radius];
const exit:Point=[ROUNDABOUT.x+ux*ROUNDABOUT.radius,ROUNDABOUT.z+uz*ROUNDABOUT.radius];
function arc(sign:number):Point[]{
  return Array.from({length:33},(_,i)=>{
    const t=Math.PI*i/32;
    return [ROUNDABOUT.x-ux*ROUNDABOUT.radius*Math.cos(t)-uz*sign*ROUNDABOUT.radius*Math.sin(t),
      ROUNDABOUT.z-uz*ROUNDABOUT.radius*Math.cos(t)+ux*sign*ROUNDABOUT.radius*Math.sin(t)];
  });
}
export const TEACH_CROSS_X=(865-650)*1.35;
export const NORTH_GATE={x:(975-650)*1.35,z:(105-445)*1.35};
const plan=(x:number,z:number):Point=>[(x-650)*1.35,(z-445)*1.35];
export const NORTH_GATE_ROAD:Point[]=[[968,373],[968,285],[968,240],[1000,213],[1000,175],[975,142],[975,105]].map(([x,z])=>plan(x!,z!));
// The annotated aerial shows uninterrupted water here, not a cross-lake road.
// Drop only the fictional tour connector; the north avenue joins both banks.
export const LAKE_CROSSING_INDEX=CAMPUS_EDGES.findIndex(([a,b])=>a===29&&b===40);
export const TOUR_ROADS:Point[][]=[...CAMPUS_ROADS.flatMap((road,i)=>i===LAKE_CROSSING_INDEX?[]:i===avenueIndex?
  [[a,entry],arc(1),arc(-1),[exit,...avenue.slice(1)]]:[road]),NORTH_GATE_ROAD];
// North is -Z. The named road changes at the teaching building, not at the island.
export const TEACH_CROSS_Z=a[1]+(TEACH_CROSS_X-a[0])*uz/ux;
export function crossRoadName(x:number){return x<TEACH_CROSS_X?'翰林路':'逸仙大道';}
export const HANLIN_AXIS:Point[]=[[505,368],[596,394],[649,409],[716,428],[755,448],[805,460],[859,474]].map(([x,z])=>plan(x!,z!));
export function hanlinZAt(x:number){
  for(let i=1;i<HANLIN_AXIS.length;i++){
    const [ax,az]=HANLIN_AXIS[i-1]!,[bx,bz]=HANLIN_AXIS[i]!;
    if(x<=bx)return az+(x-ax)*(bz-az)/(bx-ax);
  }return TEACH_CROSS_Z;
}
export const TOUR_ROAD_LABELS=[
  {name:'翰林路',x:plan(690,420)[0],z:hanlinZAt(plan(690,420)[0])},
  {name:'逸仙大道',x:plan(1070,535)[0],z:plan(1070,535)[1]},
];
export function insideRoundabout(x:number,z:number,margin=0){
  return Math.hypot(x-ROUNDABOUT.x,z-ROUNDABOUT.z)<=ROUNDABOUT.island+margin;
}
// In the current v3 schematic the avenue runs gently southeast, not exactly
// horizontal on the page. Haiqin 1, 3 and 4 retain the perpendicular axis;
// Haiqin 2 occupies the road-safe parcel immediately north of Yixian.
export function avenueZAt(x:number) {
  const j=CAMPUS_ROADS[CAMPUS_EDGES.findIndex(([a,b])=>a===9&&b===10)]!;
  const p=j[0]!,q=j[j.length-1]!;
  return p[1]+(x-p[0])*(q[1]-p[1])/(q[0]-p[0]);
}

export function campusBounds(roads: readonly (readonly [number, number][])[] = TOUR_ROADS) {
  const points = roads.flat();
  const minX = Math.min(...points.map(p => p[0])) - TOUR_PADDING;
  const maxX = Math.max(...points.map(p => p[0])) + TOUR_PADDING + 150; // east coast paper strip
  const minZ = Math.min(...points.map(p => p[1])) - TOUR_PADDING;
  const maxZ = Math.max(...points.map(p => p[1])) + TOUR_PADDING;
  return { minX, maxX, minZ, maxZ, x: (minX + maxX) / 2, z: (minZ + maxZ) / 2,
    width: maxX - minX, depth: maxZ - minZ };
}

export const TOUR_BOUNDS = campusBounds();

export function tourRoadDistance(x: number, z: number): number {
  return Math.min(...TOUR_ROADS.map(road => campusRoadDistance(x, z, road)));
}

export function tourSpawn() {
  const [a, b] = TOUR_ROADS[0]!;
  return { x: a![0], z: a![1], yaw: Math.atan2(a![0] - b![0], a![1] - b![1]) };
}

export function withinTourBounds(x: number, z: number) {
  const b = TOUR_BOUNDS;
  return x >= b.minX + 3 && x <= b.maxX - 3 && z >= b.minZ + 3 && z <= b.maxZ - 3;
}

// Bounding sphere fit in both portrait and landscape, independent of renderer resolution.
export function overviewDistance(aspect: number, verticalFov = 42): number {
  const half = verticalFov * Math.PI / 360;
  const horizontal = Math.atan(Math.tan(half) * Math.max(0.1, aspect));
  return Math.hypot(TOUR_BOUNDS.width, TOUR_BOUNDS.depth) / 2 / Math.sin(Math.min(half, horizontal)) * 1.08;
}
