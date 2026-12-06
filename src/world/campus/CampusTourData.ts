import { CAMPUS_ROADS, CAMPUS_EDGES, campusRoadDistance } from '../CampusRoutes';

export const TOUR_ROAD_WIDTH = 14;
export const TOUR_TOP_SPEED = 36; // km/h, independent of race tuning
export const TOUR_PADDING = 50;
type Point=[number,number];
// Four-way Yixian / north gate junction, tour only.
const plan=(x:number,z:number):Point=>[(x-650)*1.35,(z-445)*1.35];
const avenue=CAMPUS_ROADS[CAMPUS_EDGES.findIndex(([a,b])=>a===7&&b===8)]!;
const a=avenue[0]!,b=avenue[1]!;
const ux=(b[0]-a[0])/Math.hypot(b[0]-a[0],b[1]-a[1]),uz=(b[1]-a[1])/Math.hypot(b[0]-a[0],b[1]-a[1]);
const [cx,cz]=plan(970,501);
export const ROUNDABOUT={x:cx,z:cz,radius:15,island:7.5};
export const ROUNDABOUT_PORTS:Point[]=[[cx+15,cz],[cx,cz+15],[cx-15,cz],[cx,cz-15]];
const [east,south,west,north]=ROUNDABOUT_PORTS as [Point,Point,Point,Point];
export const ROUNDABOUT_ARCS:Point[][]=ROUNDABOUT_PORTS.map((p,i)=>Array.from({length:33},(_,j)=>{
  if(j===0)return p;if(j===32)return ROUNDABOUT_PORTS[(i+1)%4]!;
  const t=(i+j/32)*Math.PI/2;return [cx+15*Math.cos(t),cz+15*Math.sin(t)] as Point;
}));
const WEST_APPROACH:Point[]=[a,b,west];
export const EAST_APPROACH:Point[]=[east,plan(1015,514),plan(1060,533)];
// Southern arm ends on the dry northwestern verge of the expanded lake.
const SOUTH_APPROACH:Point[]=[south,plan(965,535),plan(965,545)];
export const TEACH_CROSS_X=(865-650)*1.35;
export const NORTH_GATE={x:(975-650)*1.35,z:(105-445)*1.35};
export const NORTH_GATE_ROAD:Point[]=[north,...[[975,455],[973,410],[968,373],[975,300],[975,240],[975,142],[975,105]].map(([x,z])=>plan(x!,z!))];
export const HANLIN_PERIMETER:Point[]=[[489,428],[500,490],[540,540],[590,565],[660,595],[740,625],[780,645],[817,654]].map(([x,z])=>plan(x!,z!));
// Northeast entrance and the southern return shown in the user's marked aerial.
 // All coordinates use the existing v3 schematic, not GPS survey data.
export const NORTHEAST_GATE_ROAD:Point[]=[[1165,436],[1160,467],[1162,493],[1161,527]].map(([x,z])=>plan(x!,z!));
const ne=NORTHEAST_GATE_ROAD[0]!,next=NORTHEAST_GATE_ROAD[1]!;
export const NORTHEAST_GATE={x:ne[0],z:ne[1],yaw:Math.atan2(ne[0]-next[0],ne[1]-next[1])};
const westTurnX=1038+(1049-1038)*(824-788)/(842-788);
export const HAIQIN_RETURN_ROAD:Point[]=[[1143,794],[1121,819],[1086,824],[1065,826],[westTurnX,824]].map(([x,z])=>plan(x!,z!));
// The annotated aerial shows uninterrupted water here, not a cross-lake road.
// Drop only the fictional tour connector; the north avenue joins both banks.
export const LAKE_CROSSING_INDEX=CAMPUS_EDGES.findIndex(([a,b])=>a===29&&b===40);
const revisedEdges=new Set(['13:14','14:15','15:16','16:6','4:42','42:15','5:43','43:16','42:43','6:17','16:17','17:18','6:35','35:34','34:7','31:9','7:8','8:9','8:30','8:29','37:36','29:28','28:20','28:27']);
// Keep the north-going branch on the east edge of the new pedestrian plaza.
export const RONGYUAN_ACCESS:Point[]=[[655,342],[655,318],[648,290],[641,255],[633,225]].map(([x,z])=>plan(x!,z!));
export const RONGYUAN_JUNCTION=plan(655,342);
export const TOUR_ROADS:Point[][]=[...CAMPUS_ROADS.filter((_,i)=>i!==LAKE_CROSSING_INDEX&&!revisedEdges.has(CAMPUS_EDGES[i]!.join(':'))),
  WEST_APPROACH,EAST_APPROACH,SOUTH_APPROACH,...ROUNDABOUT_ARCS,NORTH_GATE_ROAD,HANLIN_PERIMETER,RONGYUAN_ACCESS,NORTHEAST_GATE_ROAD,HAIQIN_RETURN_ROAD];
// North is -Z. The named road changes at the teaching building, not at the island.
export const TEACH_CROSS_Z=a[1]+(TEACH_CROSS_X-a[0])*uz/ux;
export function crossRoadName(x:number){return x<TEACH_CROSS_X?'翰林路':'逸仙大道';}
export const HANLIN_AXIS:Point[]=[[505,368],[596,394],[649,409],[716,428],[755,448],[805,460],[859,474]].map(([x,z])=>plan(x!,z!));
// Select the physically nearest segment, rather than assuming the road is
// horizontal or selecting a segment by the parcel's X coordinate alone.
export function hanlinPerpendicularYaw(x:number,z:number){
  let best=Infinity,yaw=0;
  for(let i=1;i<HANLIN_AXIS.length;i++){
    const [ax,az]=HANLIN_AXIS[i-1]!,[bx,bz]=HANLIN_AXIS[i]!;
    const dx=bx-ax,dz=bz-az,len=dx*dx+dz*dz;
    if(!len)continue;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/len));
    const d=(x-ax-t*dx)**2+(z-az-t*dz)**2;
    if(d<best){best=d;yaw=-Math.atan2(dz,dx);}
  }
  return yaw;
}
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
// horizontal on the page. Haiqin 3/4 retain the perpendicular axis;
// Haiqin 1/2 occupy adjacent road-safe parcels north of Yixian.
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

// Authored opening itinerary. These are existing road vertices (and two new
// connections), in travel order. Graph intersections are expanded into edges
// by the planner so coverage is counted on the actual road network.
const roadFrom=(a:number,b:number):Point[]=>{
  const i=CAMPUS_EDGES.findIndex(([x,y])=>(x===a&&y===b)||(x===b&&y===a));
  if(i<0)throw Error('Missing campus road '+a+':'+b);
  return CAMPUS_EDGES[i]![0]===a?CAMPUS_ROADS[i]!:[...CAMPUS_ROADS[i]!].reverse();
};
const append=(points:Point[],more:readonly Point[])=>{for(const p of more){const last=points[points.length-1];if(!last||Math.hypot(p[0]-last[0],p[1]-last[1])>1e-5)points.push(p);}};
export const HAIQIN_INTRO_POINTS:readonly Point[]=(()=>{
  const points:Point[]=[];
  append(points,NORTHEAST_GATE_ROAD);
  // Southbound on the east side of Haiqin 1–5.
  append(points,roadFrom(32,10).slice(-2));
  append(points,roadFrom(10,25));append(points,roadFrom(25,24));
  append(points,roadFrom(24,23).slice(0,2));
  // Turn around No.5 and return north along the west bank of the district.
  append(points,HAIQIN_RETURN_ROAD);
  append(points,[plan(1038,788),plan(1030,738)]);
  append(points,roadFrom(27,26));append(points,roadFrom(26,9));
  // At Yixian Avenue turn west towards the teaching block; use one of the
  // existing roundabout arcs, not a direct line through the island.
  append(points,[...EAST_APPROACH].reverse());
  append(points,[...ROUNDABOUT_ARCS[3]!].reverse());append(points,[...ROUNDABOUT_ARCS[2]!].reverse());
  append(points,[...WEST_APPROACH].reverse());
  return points;
})();
export function tourSpawn() { return {...NORTHEAST_GATE}; }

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
