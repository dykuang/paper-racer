// Campus v3: hand-traced from the user-supplied 1271 × 889 campus plan.
// North = -Z. Source pixels are converted to game metres, not GPS coordinates.
// The western hillside paths and north access paths are adapted for fictional racing.
// No image pixels or third-party map tiles are distributed with the game.
type Point = [number, number];
type RoadTrace = [number, number, Point[]?];
export const CAMPUS_TRACK_ID = 'sysu-zhuhai';
const toWorld = ([x, y]: Point): Point => [(x - 650) * 1.35, (y - 445) * 1.35];
const PLAN_JUNCTIONS: Point[] = [[40,440],[405,364],[469,333],[505,368],[596,394],[716,428],[755,448],[859,474],[970,501],[1060,533],[1170,559],[1253,558],[435,430],[489,428],[555,490],[624,507],[710,504],[791,553],[817,654],[865,713],[912,770],[931,815],[1049,842],[1126,851],[1154,740],[1188,650],[1080,633],[1030,738],[971,702],[973,561],[968,373],[1045,409],[1120,450],[1195,483],[800,352],[754,405],[633,225],[655,342],[710,115],[680,45],[913,558],[927,637],[598,445],[679,469]];
const PLAN_ROADS: RoadTrace[] = [
  [0,1,[[78,446],[105,427],[143,445],[177,430],[225,425],[275,412],[327,389],[315,356],[307,330],[291,308],[288,275],[297,261],[319,314],[341,348],[366,360]]],
  [1,2,[[428,355],[445,335]]],
  [2,3,[[489,344]]],
  [1,12,[[416,389],[410,417]]],
  [12,13,[[459,435]]],
  [13,3,[[496,405]]],
  [3,4,[[550,379]]],
  [4,5,[[649,409]]],
  [5,6],
  [6,7,[[805,460]]],
  [7,8,[[917,488]]],
  [8,9,[[1015,514]]],
  [9,10,[[1114,546]]],
  [10,11,[[1210,567]]],
  [13,14,[[502,455],[524,477]]],
  [14,15,[[587,504]]],
  [15,16,[[666,511]]],
  [16,6,[[733,483]]],
  [4,42],
  [42,15],
  [5,43],
  [43,16],
  [42,43,[[638,457]]],
  [6,17,[[770,497]]],
  [16,17,[[751,524]]],
  [17,18,[[802,601]]],
  [18,19,[[828,686],[845,703]]],
  [19,20,[[884,738]]],
  [20,21,[[907,795]]],
  [21,22,[[963,833],[1007,840]]],
  [22,23,[[1086,847]]],
  [7,40,[[885,506]]],
  [40,41,[[921,599]]],
  [41,19,[[905,671],[882,695]]],
  [8,29,[[965,535]]],
  [29,40,[[946,555]]],
  [29,28,[[994,603],[1000,648],[987,680]]],
  [28,20,[[945,731],[926,753]]],
  [28,27,[[1002,725]]],
  [27,22,[[1038,788]]],
  [27,26,[[1039,685],[1059,654]]],
  [26,9,[[1054,587]]],
  [26,24,[[1118,668],[1141,703]]],
  [24,23,[[1143,794]]],
  [10,25,[[1181,601]]],
  [25,24,[[1175,690]]],
  [11,25,[[1225,600],[1204,632]]],
  [8,30,[[975,455],[973,410]]],
  [30,31,[[1006,389]]],
  [31,32,[[1082,430]]],
  [32,33,[[1160,467]]],
  [33,11,[[1223,512],[1242,540]]],
  [31,9,[[1050,463],[1069,488]]],
  [32,10,[[1142,492],[1161,527]]],
  [6,35,[[744,428]]],
  [35,34,[[766,382],[776,355]]],
  [34,7,[[821,394],[824,432],[844,453]]],
  [4,37,[[615,370],[630,354]]],
  [37,5,[[678,384]]],
  [37,36,[[632,324],[619,287],[625,253]]],
  [36,38,[[657,192],[683,156]]],
  [38,39,[[718,92],[705,67],[687,58]]],
];
export const CAMPUS_JUNCTIONS = PLAN_JUNCTIONS.map(toWorld);
export const CAMPUS_EDGES: [number, number][] = PLAN_ROADS.map(([a,b]) => [a,b]);
export const CAMPUS_ROADS: Point[][] = PLAN_ROADS.map(([a,b,via=[]]) =>
  [CAMPUS_JUNCTIONS[a]!, ...via.map(toWorld), CAMPUS_JUNCTIONS[b]!]);
const key = (a:number,b:number):string => [Math.min(a,b),Math.max(a,b)].join(':');
const edgeIndex = new Map(CAMPUS_EDGES.map(([a,b],i) => [key(a,b),i]));
const distance = (a:Point,b:Point):number => Math.hypot(b[0]-a[0],b[1]-a[1]);
const lerp = (a:Point,b:Point,t:number):Point => [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
export function campusRoadDistance(x:number,z:number,road:readonly Point[]):number {
  let best=Infinity;
  for(let i=1;i<road.length;i++){
    const a=road[i-1]!,b=road[i]!,dx=b[0]-a[0],dz=b[1]-a[1];
    const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/Math.max(dx*dx+dz*dz,1e-9)));
    best=Math.min(best,Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz));
  }
  return best;
}
function edgeLength(a:number,b:number):number {
  const road=CAMPUS_ROADS[edgeIndex.get(key(a,b))!]!;
  return road.reduce((sum,p,i)=>i?sum+distance(road[i-1]!,p):sum,0);
}
type Candidate = { nodes:number[]; closed:boolean; length:number };
export type CampusRoute = { id:string; name:string; nodes:number[]; points:Point[]; closed:boolean };
export function campusRouteEdges(route:Pick<CampusRoute,'nodes'|'closed'>):[number,number][] {
  return route.nodes.slice(0,route.closed?undefined:-1).map((node,i)=>[node,route.nodes[(i+1)%route.nodes.length]!]);
}
// Bound enumeration by graph distance and node count, then select a diverse catalog
// that favors coverage of unused roads and a range of route lengths.
function findCycles():Candidate[] {
  const neighbors:{node:number;length:number}[][]=CAMPUS_JUNCTIONS.map(()=>[]);
  for(const [a,b] of CAMPUS_EDGES){
    const length=edgeLength(a,b);
    neighbors[a]!.push({node:b,length}); neighbors[b]!.push({node:a,length});
  }
  const cycles:Candidate[]=[];
  for(let start=0;start<neighbors.length;start++){
    const visit=(path:number[],length:number):void=>{
      for(const {node:next,length:span} of neighbors[path[path.length-1]!]!){
        const total=length+span;
        if(total>2400)continue;
        if(next===start&&path.length>=4&&path[1]!<path[path.length-1]!){
          if(total>=740)cycles.push({nodes:path,closed:true,length:total});
        }else if(next>start&&path.length<20&&!path.includes(next))visit([...path,next],total);
      }
    };
    visit([start],0);
  }
  cycles.sort((a,b)=>a.length-b.length||a.nodes.join(',').localeCompare(b.nodes.join(',')));
  const chosen:Candidate[]=[],used=new Set<string>();
  while(chosen.length<28&&cycles.length){
    const target=740+(2400-740)*(chosen.length%7)/6;
    let best=0,bestScore=-Infinity;
    cycles.forEach((c,i)=>{
      const fresh=campusRouteEdges(c).filter(([a,b])=>!used.has(key(a,b))).length;
      const score=fresh*150-Math.abs(c.length-target)*.18;
      if(score>bestScore){best=i;bestScore=score;}
    });
    const c=cycles.splice(best,1)[0]!;
    chosen.push(c);campusRouteEdges(c).forEach(([a,b])=>used.add(key(a,b)));
  }
  return chosen;
}
const OPEN_TRAILS:number[][]=[[0,1,2,3,4,5,6,7,8,9,10,11],[39,38,36,37,4,42,15,16,17,18,19,20,21,22,23],[0,1,12,13,14,15,16,6,35,34,7,40,41,19,20,28,27,22],[39,38,36,37,5,6,7,8,30,31,32,33,11,25,24,23],[13,3,4,42,43,5,6,17,18,19,41,40,29,8,9,26,24,23],[39,38,36,37,4,42,43,5,4,3,2,1,0],[0,1,12,13,3,4,5,43,42,4,37,36,38,39],[30,31,32,33,11,10,9,8,29,28,20,21,22,23,24,26,9,31]];
const CROSSING_LOOPS:number[][]=[[4,3,13,14,15,42,4,5,37],[8,7,40,29,8,9,31,30]];
function candidate(nodes:number[],closed:boolean):Candidate {
  return {nodes,closed,length:campusRouteEdges({nodes,closed}).reduce((sum,[a,b])=>sum+edgeLength(a,b),0)};
}
// Follow the same digitized polylines used by the map and the background road mesh.
// Round corners locally, retaining the shape of every road rather than cutting
// across lakes or blocks with a spline between distant junctions.
function racePoints(nodes:number[],closed:boolean):Point[] {
  const raw:Point[]=[];
  for(const [a,b] of campusRouteEdges({nodes,closed})){
    const index=edgeIndex.get(key(a,b))!;
    const road=CAMPUS_EDGES[index]![0]===a?CAMPUS_ROADS[index]!:[...CAMPUS_ROADS[index]!].reverse();
    raw.push(...road.slice(0,-1));
    if(!closed&&b===nodes[nodes.length-1])raw.push(road[road.length-1]!);
  }
  const corners=raw.map((p,i)=>{
    if(!closed&&(i===0||i===raw.length-1))return [p,p,p] as [Point,Point,Point];
    const prev=raw[(i+raw.length-1)%raw.length]!,next=raw[(i+1)%raw.length]!;
    const trim=Math.min(18,distance(prev,p)*.23,distance(p,next)*.23);
    const entry=lerp(p,prev,trim/distance(prev,p)),exit=lerp(p,next,trim/distance(p,next));
    const mid=lerp(lerp(entry,p,.5),lerp(p,exit,.5),.5);
    return [entry,mid,exit] as [Point,Point,Point];
  });
  const points:Point[]=[];
  let start=0,longest=-1;
  const push=(p:Point):void=>{if(!points.length||distance(points[points.length-1]!,p)>.01)points.push(p);};
  for(let i=0;i<corners.length;i++){
    const [entry,mid,exit]=corners[i]!;
    push(entry);push(mid);push(exit);
    if(!closed&&i===corners.length-1)break;
    const next=corners[(i+1)%corners.length]![0];
    const span=distance(exit,next);
    push(lerp(exit,next,.5));
    if(span>longest){longest=span;start=points.length-1;}
  }
  return closed?[...points.slice(start),...points.slice(0,start)]:points;
}
const candidates=[...findCycles(),...CROSSING_LOOPS.map(n=>candidate(n,true)),...OPEN_TRAILS.map(n=>candidate(n,false))].filter(route=>{
  const keys=campusRouteEdges(route).map(([a,b])=>key(a,b));
  return keys.every(k=>edgeIndex.has(k))&&new Set(keys).size===keys.length;
});
export const CAMPUS_ROUTES:CampusRoute[]=candidates.flatMap((route,index)=>[false,true].map(reverse=>{
  const nodes=reverse?[...route.nodes].reverse():[...route.nodes];
  const crossing=new Set(nodes).size<nodes.length;
  return {id:`${CAMPUS_TRACK_ID}:campus-v3:${index+1}:${reverse?'reverse':'forward'}`,
    name:`路线 ${index+1} · ${route.closed?'环线':'单程'}${crossing?'·交叉':''} · ${reverse?'反向':'正向'}`,
    nodes,closed:route.closed,points:racePoints(nodes,route.closed)};
}));
export function selectCampusRoute(seed:number):CampusRoute {
  let hash=(seed>>>0)^0x9e3779b9;
  hash=Math.imul(hash^(hash>>>16),0x85ebca6b);
  hash=Math.imul(hash^(hash>>>13),0xc2b2ae35);
  hash=(hash^(hash>>>16))>>>0;
  return CAMPUS_ROUTES[hash%CAMPUS_ROUTES.length]!;
}
