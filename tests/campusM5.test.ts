import { describe,it,expect } from 'vitest';
import { AUTO_GRAPH,buildTourGraph,planCampusTour,CampusAutoDriver,canJoinTour,AUTO_CRUISE } from '../src/world/campus/CampusAutoRoute';
import { TOUR_ROADS,tourSpawn } from '../src/world/campus/CampusTourData';
import { onTourRoad,canTourDrive } from '../src/world/campus/CampusDrive';
import { createVehicleState } from '../src/vehicle/Vehicle';
import { CampusStory,STORY_CHAPTERS,storyFold,loadStamps,saveStamps,GUIDE_POINTS } from '../src/world/campus/CampusStory';
import { disposeScene } from '../src/world/disposeScene';

describe('campus M5 storybook',()=>{
  it('joins interior crossings, repeats roads, and does not invent disconnected links',()=>{
    const graph=buildTourGraph([[[0,0],[10,0]],[[5,-5],[5,5]],[[30,30],[40,30]]]);
    const plan=planCampusTour(0,0,graph);
    expect(graph.nodes.some(([x,z])=>x===5&&z===0)).toBe(true);
    expect(plan.reachable).toBe(4);expect(plan.total).toBe(5);
    expect(new Set(plan.legs.filter(l=>l.edge>=0).map(l=>l.edge)).size).toBe(4);
    expect(plan.legs.length).toBeGreaterThan(4);
    for(let i=1;i<plan.legs.length;i++)expect(plan.legs[i]!.a).toEqual(plan.legs[i-1]!.b);
  });
  it('plans continuous coverage of every actual tour polyline, including both arcs and north access',()=>{
    const p=tourSpawn(),plan=planCampusTour(p.x,p.z);
    expect(canJoinTour(p.x,p.z)).toBe(true);
    expect(plan.reachable).toBe(AUTO_GRAPH.edges.length);
    expect(plan.roadTotals.length).toBe(TOUR_ROADS.length);
    expect(new Set(plan.legs.filter(l=>l.road>=0).map(l=>l.road)).size).toBe(TOUR_ROADS.length);
    expect(plan.legs.length).toBeGreaterThan(plan.reachable);
    for(let i=0;i<plan.legs.length;i++){
      const l=plan.legs[i]!;
      if(i)expect(l.a).toEqual(plan.legs[i-1]!.b);
      for(let j=0;j<=Math.ceil(l.length);j++){
        const t=j/Math.max(1,Math.ceil(l.length)),x=l.a[0]+(l.b[0]-l.a[0])*t,z=l.a[1]+(l.b[1]-l.a[1])*t;
        expect(onTourRoad(x,z)).toBe(true);expect(canTourDrive(x,z)).toBe(true);
      }
    }
  });
  it('simulates all reachable roads without teleporting, honours pause and counts each edge once',()=>{
    const p=tourSpawn(),driver=new CampusAutoDriver(createVehicleState(p.x,p.z,p.yaw));
    driver.paused=true;const before=driver.tick(.05);expect(driver.distance).toBe(0);
    expect(before.speed).toBe(0);driver.paused=false;
    let ticks=0,previous=before;
    while(!driver.completed&&!driver.blocked&&ticks++<160000){
      const state=driver.tick(.05);
      if(ticks%50===0){
        expect(Math.hypot(state.x-previous.x,state.z-previous.z)).toBeLessThanOrEqual(AUTO_CRUISE*.05+1e-5);
        expect(state.speed).toBeLessThanOrEqual(AUTO_CRUISE+1e-6);
      }
      previous=state;
    }
    expect(driver.blocked).toBe(false);expect(driver.completed).toBe(true);
    expect(driver.roadsCovered).toBe(TOUR_ROADS.length);expect(driver.progress).toBe(1);
    expect(driver.distance).toBeCloseTo(driver.plan.length,3);
  },20000);
  it('stops on unexpected blockage without counting an untravelled edge',()=>{
    const p=tourSpawn(),driver=new CampusAutoDriver(createVehicleState(p.x,p.z,p.yaw));
    for(let i=0;i<200&&!driver.blocked;i++)driver.tick(.05,()=>false);
    expect(driver.blocked).toBe(true);expect(driver.covered.size).toBe(0);
    expect(driver.state.x).toBe(p.x);expect(driver.state.z).toBe(p.z);
  });
  it('uses rigid hinge motion and location chapters, and honours reduced motion',()=>{
    expect(storyFold(0)).toBeCloseTo(-Math.PI/2);expect(storyFold(1.2)).toBe(0);
    const c=STORY_CHAPTERS[0]!,story=new CampusStory(false);
    expect(story.update(.05,c.anchor[0],c.anchor[1],true)).toBeDefined();
    expect(story.group.children.some(o=>o.visible&&o.name.startsWith('story-'))).toBe(true);
    story.reset();expect(story.group.children.filter(o=>o.name.startsWith('story-')).every(o=>!o.visible)).toBe(true);
    disposeScene(story.group);
    const quiet=new CampusStory(true);quiet.update(.3,c.anchor[0],c.anchor[1],true);
    expect(quiet.group.children.filter(o=>o.name.startsWith('story-')).every(o=>!o.visible)).toBe(true);
    disposeScene(quiet.group);
  });
  it('saves and restores only valid local stamp identifiers',()=>{
    let value:string|null=null;const storage={getItem:()=>value,setItem:(_key:string,data:string)=>{value=data;}};
    const id=GUIDE_POINTS[0]!.id;
    saveStamps(storage,new Set([id,'invalid-id']));
    expect([...loadStamps(storage)]).toEqual([id]);
    value='broken';expect(loadStamps(storage).size).toBe(0);
  });
});
