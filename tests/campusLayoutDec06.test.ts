import {describe,it,expect} from 'vitest';
import {CAMPUS_BLOCKS,BASKETBALL_TERRACE,BASKETBALL_ELEVATION,fieldElevation,HANLIN_LAWN,YIN_LAKE,YIN_PARK,insidePatch,CAMPUS_TREES,insideOpenSpace} from '../src/world/campus/CampusEnvironmentData';
import {NORTH_GATE,NORTH_GATE_ROAD,ROUNDABOUT,ROUNDABOUT_PORTS,TOUR_ROADS,HANLIN_AXIS,hanlinZAt,tourRoadDistance,tourSpawn} from '../src/world/campus/CampusTourData';
import {TEACH_CLEAR_HEIGHT,TEACH_HEIGHT} from '../src/world/campus/CampusLandmarkData';
import {AUTO_GRAPH,planCampusTour} from '../src/world/campus/CampusAutoRoute';
import {canTourDrive,onTourRoad} from '../src/world/campus/CampusDrive';
import {createCampusWorld} from '../src/world/campus/CampusWorld';
import {blockPlan} from '../src/world/campus/styles/StorybookPlan';
import {LIFE_ACTORS,lifePose} from '../src/world/campus/CampusLife';
import {disposeScene} from '../src/world/disposeScene';
describe('corrected northeast / Hanlin / Rongyuan layout',()=>{
  const kind=(k:string)=>CAMPUS_BLOCKS.find(b=>b.kind===k)!;
  it('places the gym west of Haiqin 1/2, tennis across the north road from the statue and food southeast of north gate',()=>{
    const gym=kind('gym'),ten=kind('tennis'),statue=kind('statue'),h=CAMPUS_BLOCKS.filter(b=>b.kind==='haiqin');
    expect(gym.x).toBeLessThan(h[0]!.x);expect(Math.abs(gym.z-h[0]!.z)).toBeLessThan(12);
    expect(ten.x).toBeGreaterThan(statue.x);expect(ten.x).toBeLessThan(gym.x);
    expect(kind('jinfood').x).toBeGreaterThan(NORTH_GATE.x);expect(kind('jinfood').z).toBeGreaterThan(NORTH_GATE.z);
    expect(NORTH_GATE_ROAD[0]).toEqual(ROUNDABOUT_PORTS[3]);
    expect(canTourDrive(ROUNDABOUT.x,ROUNDABOUT.z)).toBe(false);
    expect(planCampusTour(tourSpawn().x,tourSpawn().z).reachable).toBe(AUTO_GRAPH.edges.length);
  });
  it('keeps the lawn, N-S pitch, enlarged Yin lake and park in their correct relation',()=>{
    const han=CAMPUS_BLOCKS.filter(b=>b.kind==='hanlin'),first=han[0]!,pitch=kind('football');
    expect(han).toHaveLength(4);expect(pitch.x).toBeLessThan(first.x);expect(pitch.x).toBeGreaterThan(han[1]!.x);expect(pitch.depth).toBeGreaterThan(pitch.width);
    expect(YIN_LAKE.rx).toBeGreaterThan(30);expect(YIN_LAKE.rz).toBeGreaterThan(55);
    expect(first.x).toBeLessThan(YIN_PARK.x);expect(YIN_PARK.x).toBeLessThan(YIN_LAKE.x);
    expect(YIN_LAKE.z-YIN_LAKE.rz).toBeLessThan(hanlinZAt(YIN_LAKE.x)+25);
    expect(insideOpenSpace(HANLIN_LAWN.x,HANLIN_LAWN.z)).toBe(true);
    expect(CAMPUS_TREES.some(t=>insideOpenSpace(t.x,t.z,3))).toBe(false);
    expect(canTourDrive(YIN_LAKE.x,YIN_LAKE.z)).toBe(false);
    expect(canTourDrive(YIN_PARK.x,YIN_PARK.z)).toBe(true);
  });
  it('orients football pitch normal to the nearest Hanlin segment, preserving the lawn and local goal axis',()=>{
    const p=kind('football');
    // Independently rank segments by the actual projected point distance.
    const segments=HANLIN_AXIS.slice(1).map((b,i)=>{
      const a=HANLIN_AXIS[i]!,dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
      const u=Math.max(0,Math.min(len,((p.x-a[0])*dx+(p.z-a[1])*dz)/len));
      return {dx:dx/len,dz:dz/len,d:Math.hypot(p.x-a[0]-u*dx/len,p.z-a[1]-u*dz/len)};
    }).sort((a,b)=>a.d-b.d);
    const road=segments[0]!;
    expect(Math.sin(p.yaw)*road.dx+Math.cos(p.yaw)*road.dz).toBeCloseTo(0,8);
    expect(p.yaw).not.toBe(0);
    for(const u of [-1,-.5,0,.5,1])for(const v of [-1,-.5,0,.5,1]){
      const lx=u*p.width/2,lz=v*p.depth/2,x=p.x+lx*Math.cos(p.yaw)+lz*Math.sin(p.yaw),z=p.z-lx*Math.sin(p.yaw)+lz*Math.cos(p.yaw);
      expect(insidePatch(HANLIN_LAWN,x,z)).toBe(false);
      expect(tourRoadDistance(x,z)).toBeGreaterThan(8);
    }
    const goals=blockPlan(p);
    expect(goals).toHaveLength(2);
    for(const goal of goals)expect(goal.yaw).toBeCloseTo(p.yaw,8);
    expect((goals[1]!.x-goals[0]!.x)*road.dx+(goals[1]!.z-goals[0]!.z)*road.dz).toBeCloseTo(0,8);
    const world=createCampusWorld();
    expect(world.getObjectByName(p.id)?.rotation.y).toBeCloseTo(p.yaw,8);
    disposeScene(world);
  });
  it('creates eight elevated basketball courts and the plaza with curved and fan wings in both styles',()=>{
    const courts=CAMPUS_BLOCKS.filter(b=>b.kind==='court');
    expect(courts).toHaveLength(8);expect(BASKETBALL_ELEVATION).toBeCloseTo(TEACH_CLEAR_HEIGHT+(TEACH_HEIGHT-TEACH_CLEAR_HEIGHT-.9)/4);
    for(const c of courts){expect(insidePatch(BASKETBALL_TERRACE,c.x,c.z)).toBe(true);expect(fieldElevation(c)).toBe(BASKETBALL_ELEVATION);expect(blockPlan(c).every(p=>p.base===BASKETBALL_ELEVATION)).toBe(true);}
    for(const a of LIFE_ACTORS.filter(a=>a.field?.kind==='court'))expect(lifePose(a,2).y).toBeCloseTo(BASKETBALL_ELEVATION+.2);
    expect(canTourDrive(BASKETBALL_TERRACE.x,BASKETBALL_TERRACE.z)).toBe(false);
    const rong=CAMPUS_BLOCKS.filter(b=>b.district==='榕园');
    expect(rong).toHaveLength(5);for(let i=1;i<rong.length;i++)expect(rong[i]!.z).toBeLessThan(rong[i-1]!.z);
    const world=createCampusWorld();
    for(const c of courts)expect(world.getObjectByName(c.id)?.position.y).toBe(BASKETBALL_ELEVATION);
    expect(world.getObjectByName('campus-basketball-terrace')).toBeDefined();
    expect(world.getObjectByName(kind('rong-plaza').id)?.userData.planShape).toBe('rongyuan-concentric-plaza');
    expect(world.getObjectByName(kind('rong-arc').id)?.userData.planShape).toBe('rongyuan-curved-west-wing');
    expect(world.getObjectByName(kind('rong-fan').id)?.userData.planShape).toBe('rongyuan-fan-east-wing');
    expect(blockPlan(kind('rong-arc'))).toHaveLength(7);expect(blockPlan(kind('rong-fan'))).toHaveLength(5);
    disposeScene(world);
  });
  it('keeps every adapted road driveable',()=>{
    for(const road of TOUR_ROADS)for(let i=1;i<road.length;i++){
      const a=road[i-1]!,b=road[i]!,n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1]));
      for(let j=0;j<=n;j++){const t=j/n,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;if(!onTourRoad(x,z)||!canTourDrive(x,z))throw Error('Blocked revised road '+x+','+z);}
    }
    expect(tourRoadDistance(YIN_LAKE.x,YIN_LAKE.z)).toBeGreaterThan(20);
  });
});
