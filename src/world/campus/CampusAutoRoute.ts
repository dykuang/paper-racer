import { TOUR_ROADS, TOUR_ROAD_WIDTH, HAIQIN_INTRO_POINTS, NORTHEAST_GATE } from './CampusTourData';
import { canTourDrive, onTourRoad } from './CampusDrive';
import { createVehicleState, type VehicleState } from '../../vehicle/Vehicle';

type Point = [number,number];
type Segment = {a:Point;b:Point;road:number;cuts:number[]};
type Edge = {a:number;b:number;road:number;length:number};
type Graph = {nodes:Point[];edges:Edge[];adj:number[][];roadTotals:number[]};
export type TourLeg = {a:Point;b:Point;length:number;edge:number;road:number};
const dist=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const mix=(a:Point,b:Point,t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const angle=(a:Point,b:Point)=>Math.atan2(a[0]-b[0],a[1]-b[1]);
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const cross=(ax:number,az:number,bx:number,bz:number)=>ax*bz-az*bx;
function projection(p:Point,a:Point,b:Point){
  const dx=b[0]-a[0],dz=b[1]-a[1];
  return clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1),0,1);
}

// Split the *tour* polylines at their actual at-grade crossings, including
// interior junctions, both roundabout arcs and the additional north-gate road.
export function buildTourGraph(roads:readonly (readonly Point[])[]=TOUR_ROADS):Graph{
  const segs:Segment[]=[];
  roads.forEach((road,i)=>{for(let j=1;j<road.length;j++){
    const a=road[j-1]!,b=road[j]!;
    if(dist(a,b)>1e-5)segs.push({a,b,road:i,cuts:[0,1]});
  }});
  for(let i=0;i<segs.length;i++)for(let j=i+1;j<segs.length;j++){
    const s=segs[i]!,t=segs[j]!,rx=s.b[0]-s.a[0],rz=s.b[1]-s.a[1],sx=t.b[0]-t.a[0],sz=t.b[1]-t.a[1];
    const qx=t.a[0]-s.a[0],qz=t.a[1]-s.a[1],den=cross(rx,rz,sx,sz);
    if(Math.abs(den)>1e-8){
      const u=cross(qx,qz,sx,sz)/den,v=cross(qx,qz,rx,rz)/den;
      if(u>=-1e-7&&u<=1+1e-7&&v>=-1e-7&&v<=1+1e-7){s.cuts.push(clamp(u,0,1));t.cuts.push(clamp(v,0,1));}
    }else{
      // Also connect shared endpoints on overlapping collinear segments.
      for(const p of [t.a,t.b]){const u=projection(p,s.a,s.b);if(dist(p,mix(s.a,s.b,u))<1e-5)s.cuts.push(u);}
      for(const p of [s.a,s.b]){const v=projection(p,t.a,t.b);if(dist(p,mix(t.a,t.b,v))<1e-5)t.cuts.push(v);}
    }
  }
  const nodes:Point[]=[],edges:Edge[]=[],adj:number[][]=[],roadTotals=roads.map(()=>0);
  const node=(p:Point)=>{
    const old=nodes.findIndex(q=>dist(p,q)<1e-4);
    if(old>=0)return old;
    nodes.push(p);adj.push([]);return nodes.length-1;
  };
  for(const s of segs){
    const cuts=[...s.cuts].sort((a,b)=>a-b).filter((v,i,a)=>i===0||v-a[i-1]!>1e-7);
    for(let i=1;i<cuts.length;i++){
      const p=mix(s.a,s.b,cuts[i-1]!),q=mix(s.a,s.b,cuts[i]!),a=node(p),b=node(q);
      if(a===b)continue;
      const id=edges.length;edges.push({a,b,road:s.road,length:dist(p,q)});
      adj[a]!.push(id);adj[b]!.push(id);roadTotals[s.road]!++;
    }
  }
  return {nodes,edges,adj,roadTotals};
}
export const AUTO_GRAPH=buildTourGraph();
export function nearestTourPoint(x:number,z:number,graph= AUTO_GRAPH){
  const p:Point=[x,z];let best=Infinity,edge=-1,point:Point=p;
  graph.edges.forEach((e,i)=>{
    const a=graph.nodes[e.a]!,b=graph.nodes[e.b]!,q=mix(a,b,projection(p,a,b)),d=dist(p,q);
    if(d<best){best=d;edge=i;point=q;}
  });
  return {point,edge,distance:best};
}
function leg(a:Point,b:Point,edge=-1,road=-1):TourLeg{return {a,b,edge,road,length:dist(a,b)};}
export type TourPlan = {legs:TourLeg[];reachable:number;total:number;length:number;roadTotals:number[]};

// Greedy route inspection: prefer unvisited incident edges; when trapped, take
// the shortest road-only path to a vertex incident to another unvisited edge.
// Every reachable edge is consumed once or more; repeats are never counted twice.
export function planCampusTour(x:number,z:number,g= AUTO_GRAPH):TourPlan{
  const start=nearestTourPoint(x,z,g),legs:TourLeg[]=[],seen=new Set<number>();
  const finish=()=>({legs,reachable:seen.size,total:g.edges.length,length:legs.reduce((s,l)=>s+l.length,0),roadTotals:g.roadTotals});
  if(start.edge<0)return finish();
  const first=g.edges[start.edge]!;
  const a=g.nodes[first.a]!,b=g.nodes[first.b]!;
  let current=dist(start.point,a)<=dist(start.point,b)?first.a:first.b;
  const original:Point=[x,z];
  if(dist(original,start.point)>1e-5)legs.push(leg(original,start.point));
  if(dist(start.point,g.nodes[current]!)>1e-5)legs.push(leg(start.point,g.nodes[current]!));
  const other=(id:number,n:number)=>g.edges[id]!.a===n?g.edges[id]!.b:g.edges[id]!.a;
  const traverse=(id:number)=>{
    const e=g.edges[id]!,n=other(id,current);
    legs.push(leg(g.nodes[current]!,g.nodes[n]!,id,e.road));seen.add(id);current=n;
  };
  // Force the authored opening only for the real full-campus tour at the
  // northeast entrance. Generic/custom graphs and destination navigation
  // retain their original route semantics. Every prefix leg is a graph edge.
  if(g===AUTO_GRAPH&&dist(original,[NORTHEAST_GATE.x,NORTHEAST_GATE.z])<1e-4){
    for(const target of HAIQIN_INTRO_POINTS.slice(1)){
      const origin=g.nodes[current]!,span=dist(origin,target);
      if(span<1e-5)continue;
      let guard=0;
      while(dist(g.nodes[current]!,target)>1e-4){
        const here=g.nodes[current]!,remaining=dist(here,target);
        const candidates=g.adj[current]!.filter(id=>{
          const p=g.nodes[other(id,current)]!;
          return dist(p,target)<remaining-1e-5&&dist(here,p)+dist(p,target)<=remaining+1e-4;
        });
        if(!candidates.length||guard++>g.edges.length)throw Error('Disconnected Haiqin opening at '+here+' → '+target);
        candidates.sort((a,b)=>g.edges[a]!.length-g.edges[b]!.length||a-b);
        traverse(candidates[0]!);
      }
    }
  }
  while(seen.size<g.edges.length){
    const fresh=g.adj[current]!.filter(id=>!seen.has(id));
    if(fresh.length){
      // Prefer continuing on the same road and in the current heading.
      const last=legs[legs.length-1];
      fresh.sort((i,j)=>{
        const cost=(id:number)=>last?Math.abs(wrap(angle(g.nodes[current]!,g.nodes[other(id,current)]!)-angle(last.a,last.b)))+
          (g.edges[id]!.road===last.road?0:.35):g.edges[id]!.length*.001;
        return cost(i)-cost(j)||i-j;
      });
      traverse(fresh[0]!);continue;
    }
    const d=g.nodes.map(()=>Infinity),prev=g.nodes.map(()=>-1),done=new Set<number>();
    d[current]=0;let goal=-1;
    while(done.size<g.nodes.length){
      let n=-1,best=Infinity;
      d.forEach((value,i)=>{if(!done.has(i)&&value<best){best=value;n=i;}});
      if(n<0)break;
      done.add(n);
      if(g.adj[n]!.some(id=>!seen.has(id))){goal=n;break;}
      for(const id of g.adj[n]!){const next=other(id,n),nd=best+g.edges[id]!.length;if(nd<d[next]!){d[next]=nd;prev[next]=id;}}
    }
    if(goal<0)break;
    const path:number[]=[];
    for(let n=goal;n!==current;){const id=prev[n]!;if(id<0)throw Error('Broken tour path');path.push(id);n=other(id,n);}
    for(const id of path.reverse())traverse(id);
  }
  return finish();
}
// Shortest legal route between two projected points, including partial edges.
// Dijkstra uses temporary start/end nodes; no global graph mutation.
export function planLandmarkRoute(x:number,z:number,targetX:number,targetZ:number,g=AUTO_GRAPH):TourPlan|null{
  const start=nearestTourPoint(x,z,g),end=nearestTourPoint(targetX,targetZ,g);
  if(start.edge<0||end.edge<0)return null;
  const nodes=[...g.nodes,start.point,end.point],from=nodes.length-2,to=nodes.length-1;
  type Arc={to:number;leg:TourLeg};
  const adj:Arc[][]=nodes.map(()=>[]);
  const connect=(a:number,b:number,edge:number,road:number)=>{
    adj[a]!.push({to:b,leg:leg(nodes[a]!,nodes[b]!,edge,road)});
    adj[b]!.push({to:a,leg:leg(nodes[b]!,nodes[a]!,edge,road)});
  };
  g.edges.forEach((e,i)=>connect(e.a,e.b,i,e.road));
  for(const [n,p] of [[from,start],[to,end]] as const){
    const e=g.edges[p.edge]!;connect(n,e.a,p.edge,e.road);connect(n,e.b,p.edge,e.road);
  }
  if(start.edge===end.edge)connect(from,to,start.edge,g.edges[start.edge]!.road);
  const distance=nodes.map(()=>Infinity),previous:(TourLeg|undefined)[]=nodes.map(()=>undefined),parent=nodes.map(()=>-1),done=new Set<number>();
  distance[from]=0;
  while(done.size<nodes.length){
    let n=-1,best=Infinity;distance.forEach((d,i)=>{if(!done.has(i)&&d<best){n=i;best=d;}});
    if(n<0)return null;
    if(n===to)break;
    done.add(n);
    for(const a of adj[n]!){const d=best+a.leg.length;if(d<distance[a.to]!){distance[a.to]=d;parent[a.to]=n;previous[a.to]=a.leg;}}
  }
  if(!Number.isFinite(distance[to]))return null;
  const legs:TourLeg[]=[];
  for(let n=to;n!==from;n=parent[n]!){const l=previous[n];if(!l)return null;if(l.length>1e-6)legs.push(l);}
  legs.reverse();
  const original:Point=[x,z];
  if(dist(original,start.point)>1e-6)legs.unshift(leg(original,start.point));
  const ids=new Set(legs.filter(l=>l.edge>=0).map(l=>l.edge)),roadTotals=g.roadTotals.map(()=>0);
  for(const id of ids)roadTotals[g.edges[id]!.road]!++;
  return {legs,reachable:ids.size,total:ids.size,length:legs.reduce((s,l)=>s+l.length,0),roadTotals};
}
export function canJoinTour(x:number,z:number){
  const p=nearestTourPoint(x,z);
  if(p.distance>TOUR_ROAD_WIDTH*.44||!onTourRoad(x,z)||!canTourDrive(x,z))return false;
  for(let i=0;i<=12;i++){const q=mix([x,z],p.point,i/12);if(!canTourDrive(...q))return false;}
  return true;
}

export const AUTO_SPEEDS=[1,2,3] as const;
export const AUTO_CRUISE=7.5; // 27 km/h, below manual tour limit
export class CampusAutoDriver{
  readonly plan:TourPlan;
  readonly covered=new Set<number>();
  private roadDone:number[];
  private index=0;
  private offset=0;
  private travelled=0;
  private speed=0;
  private yaw:number;
  private turning=false;
  completed=false;
  blocked=false;
  paused=false;
  rate=1;
  state:VehicleState;
  constructor(initial:VehicleState,plan=planCampusTour(initial.x,initial.z)){
    this.plan=plan;this.state={...initial,speed:0,lateralSpeed:0,steering:0,yawRate:0};
    this.yaw=initial.yaw;this.roadDone=plan.roadTotals.map(()=>0);
    this.completed=!plan.legs.length;
    this.turning=Boolean(plan.legs.length)&&Math.abs(wrap(angle(plan.legs[0]!.a,plan.legs[0]!.b)-this.yaw))>.55;
  }
  get roadsCovered(){return this.roadDone.filter((n,i)=>n>0&&n===this.plan.roadTotals[i]).length;}
  get progress(){return this.plan.total?this.covered.size/this.plan.total:0;}
  get distance(){return this.travelled;}
  get currentRoad(){return this.plan.legs[this.index]?.road??-1;}
  tick(dt:number,clearance:(x:number,z:number)=>boolean=canTourDrive):VehicleState{
    if(this.paused||this.completed||this.blocked){this.speed=0;return this.state={...this.state,speed:0,steering:0};}
    const l=this.plan.legs[this.index]!;
    const targetYaw=angle(l.a,l.b);
    const error=wrap(targetYaw-this.yaw);
    if(this.turning){
      // At a sharp junction/dead end, stop and turn the paper car smoothly
      // around its centre. No off-road U-turn shortcut or teleport.
      this.yaw+=clamp(error,-dt*2.5,dt*2.5);
      this.speed=0;
      if(Math.abs(error)<.025){this.yaw=targetYaw;this.turning=false;}
      return this.state={...this.state,yaw:this.yaw,speed:0,steering:clamp(-error,-1,1)};
    }
    const next=this.plan.legs[this.index+1];
    const sharp=!next||Math.abs(wrap(angle(next.a,next.b)-targetYaw))>.55;
    const remaining=l.length-this.offset;
    const desired=Math.min(AUTO_CRUISE,l.edge<0?3:AUTO_CRUISE,sharp?Math.sqrt(Math.max(.12,2*4*remaining)):AUTO_CRUISE);
    this.speed+=clamp(desired-this.speed,-4*dt,2.7*dt);
    this.yaw+=clamp(error,-2.5*dt,2.5*dt);
    const move=Math.min(remaining,Math.max(0,this.speed)*dt);
    const off=this.offset+move,p=mix(l.a,l.b,l.length?off/l.length:1);
    if(!clearance(...p)){this.blocked=true;this.speed=0;return this.state={...this.state,speed:0,steering:0};}
    this.offset=off;this.travelled+=move;
    this.state={...createVehicleState(p[0],p[1],this.yaw),speed:this.speed,steering:clamp(-error*2,-1,1)};
    if(this.offset>=l.length-1e-6){
      if(l.edge>=0&&!this.covered.has(l.edge)){this.covered.add(l.edge);this.roadDone[l.road]!++;}
      this.index++;this.offset=0;
      if(!next){this.completed=true;this.speed=0;this.state={...this.state,speed:0,steering:0};}
      else if(sharp){this.turning=true;this.speed=0;this.state={...this.state,speed:0};}
    }
    return this.state;
  }
}
