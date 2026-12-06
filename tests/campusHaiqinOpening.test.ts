import {describe,it,expect} from 'vitest';
import {HAIQIN_INTRO_POINTS,HAIQIN_RETURN_ROAD,NORTHEAST_GATE,NORTHEAST_GATE_ROAD,TOUR_ROADS,tourSpawn,TEACH_CROSS_X} from '../src/world/campus/CampusTourData';
import {AUTO_GRAPH,planCampusTour,CampusAutoDriver,planLandmarkRoute} from '../src/world/campus/CampusAutoRoute';
import {CAMPUS_BLOCKS,MAIN_LAKE,insidePatch} from '../src/world/campus/CampusEnvironmentData';
import {canTourDrive,onTourRoad} from '../src/world/campus/CampusDrive';
import {createVehicleState} from '../src/vehicle/Vehicle';
import {createCampusWorld} from '../src/world/campus/CampusWorld';
import {storybookPlan} from '../src/world/campus/styles/StorybookPlan';
import {disposeScene} from '../src/world/disposeScene';
const distance=(a:readonly number[],b:readonly number[])=>Math.hypot(a[0]!-b[0]!,a[1]!-b[1]!);
describe('northeast gate / Haiqin opening itinerary',()=>{
  it('starts northeast of No.1 and heads south, passes all five numbered blocks in order, then returns west and north to Yixian',()=>{
    const start=tourSpawn(),h=CAMPUS_BLOCKS.filter(b=>b.kind==='haiqin').slice(0,5);
    expect(start).toEqual(NORTHEAST_GATE);expect(start.x).toBeGreaterThan(h[0]!.x);expect(start.z).toBeLessThan(h[0]!.z);
    const p=planCampusTour(start.x,start.z),points=[p.legs[0]!.a,...p.legs.map(l=>l.b)];
    let i=0;
    for(const waypoint of HAIQIN_INTRO_POINTS){
      const found=points.findIndex((q,j)=>j>=i&&distance(q,waypoint)<1e-4);expect(found).toBeGreaterThanOrEqual(i);i=found;
    }
    const prefix=points.slice(0,i+1),turn=prefix.findIndex(q=>distance(q,HAIQIN_RETURN_ROAD[0]!)<1e-4);
    expect(turn).toBeGreaterThan(0);
    // A building's latitude can lie between graph vertices, including on
    // the last east-side segment that ends at the southern turn.
    let previous=-1,travelled=0;
    const crossings=h.map(b=>{
      travelled=0;
      for(let j=1;j<=turn;j++){
        const a=prefix[j-1]!,c=prefix[j]!,length=distance(a,c);
        if(c[1]>a[1]&&a[1]<=b.z&&c[1]>=b.z){
          const t=(b.z-a[1])/(c[1]-a[1]),x=a[0]+(c[0]-a[0])*t;
          if(x>b.x)return travelled+t*length;
        }
        travelled+=length;
      }
      return -1;
    });
    for(const crossing of crossings){expect(crossing).toBeGreaterThan(previous);previous=crossing;}
    expect(prefix[turn]![1]).toBeGreaterThan(h[4]!.z);
    expect(prefix.some((q,j)=>j>turn&&q[0]<h[3]!.x&&q[1]<h[3]!.z)).toBe(true);
    expect(prefix.at(-1)![0]).toBeLessThan(TEACH_CROSS_X);
    expect(p.reachable).toBe(AUTO_GRAPH.edges.length);
    for(const l of p.legs){expect(l.edge).toBeGreaterThanOrEqual(0);expect(l.road).toBeGreaterThanOrEqual(0);}
  });
  it('keeps the marked opening on the physical road and clear of buildings and the lake',()=>{
    for(let i=1;i<HAIQIN_INTRO_POINTS.length;i++){
      const a=HAIQIN_INTRO_POINTS[i-1]!,b=HAIQIN_INTRO_POINTS[i]!,n=Math.ceil(distance(a,b)/.5);
      for(let j=0;j<=n;j++){
        const t=j/n,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;
        if(!onTourRoad(x,z)||!canTourDrive(x,z)||insidePatch(MAIN_LAKE,x,z))throw Error('Opening blocked at '+x+','+z+' segment '+i);
      }
    }
    expect(TOUR_ROADS).toContain(NORTHEAST_GATE_ROAD);expect(TOUR_ROADS).toContain(HAIQIN_RETURN_ROAD);
  });
  it('simulates the opening at 1×, 2× and 3× without teleporting; destination planner is independent',()=>{
    const s=tourSpawn(),plan=planCampusTour(s.x,s.z),end=HAIQIN_INTRO_POINTS.at(-1)!;
    const prefixLength=plan.legs.slice(0,plan.legs.findIndex(l=>distance(l.b,end)<1e-4)+1).reduce((n,l)=>n+l.length,0);
    expect(prefixLength).toBeGreaterThan(0);
    for(const rate of [1,2,3]){
      const driver=new CampusAutoDriver(createVehicleState(s.x,s.z,s.yaw),plan);driver.rate=rate;
      for(let i=0;i<200000&&driver.distance<prefixLength-1e-4&&!driver.blocked;i++)driver.tick(1/60);
      expect(driver.blocked).toBe(false);expect(driver.distance).toBeGreaterThanOrEqual(prefixLength-1e-4);
    }
    const p=planLandmarkRoute(s.x,s.z,NORTHEAST_GATE_ROAD[1]![0],NORTHEAST_GATE_ROAD[1]![1]);
    expect(p).not.toBeNull();expect(p!.length).toBeCloseTo(distance(NORTHEAST_GATE_ROAD[0]!,NORTHEAST_GATE_ROAD[1]!));
  });
  it('has a northeast gate in both visual styles',()=>{
    const w=createCampusWorld();expect(w.getObjectByName('northeast-gate-overhead')).toBeDefined();disposeScene(w);
    expect(storybookPlan().some(p=>p.id==='northeast-gate-header')).toBe(true);
  });
});
