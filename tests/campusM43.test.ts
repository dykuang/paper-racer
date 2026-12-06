import {describe,it,expect} from 'vitest';
import {CAMPUS_BLOCKS,MAIN_LAKE,insidePatch,LAKES} from '../src/world/campus/CampusEnvironmentData';
import {TOUR_ROADS,ROUNDABOUT,TOUR_ROAD_WIDTH,tourRoadDistance} from '../src/world/campus/CampusTourData';
import {canTourDrive,onTourRoad} from '../src/world/campus/CampusDrive';
import {landmark} from '../src/world/campus/CampusLandmarkData';
import {createCampusWorld} from '../src/world/campus/CampusWorld';
import {disposeScene} from '../src/world/disposeScene';

describe('M4.3 marked aerial plan',()=>{
  const kind=(name:string)=>CAMPUS_BLOCKS.find(b=>b.kind===name)!;
  it('preserves the large uninterrupted lake south of Yixian and east of teaching',()=>{
    expect(MAIN_LAKE.outline!.length).toBeGreaterThan(12);
    expect(MAIN_LAKE.rz).toBeGreaterThan(MAIN_LAKE.rx*2);
    expect(MAIN_LAKE.x).toBeGreaterThan(landmark('teaching').x);
    expect(MAIN_LAKE.z).toBeGreaterThan(ROUNDABOUT.z);
    expect(insidePatch(MAIN_LAKE,MAIN_LAKE.x,MAIN_LAKE.z)).toBe(true);
    expect(canTourDrive(MAIN_LAKE.x,MAIN_LAKE.z)).toBe(false);
    expect(onTourRoad(MAIN_LAKE.x,MAIN_LAKE.z)).toBe(false);
    for(const road of TOUR_ROADS)for(let i=1;i<road.length;i++){
      const [ax,az]=road[i-1]!,[bx,bz]=road[i]!,n=Math.ceil(Math.hypot(bx-ax,bz-az)/2);
      for(let j=0;j<=n;j++){const t=j/n;expect(insidePatch(MAIN_LAKE,ax+(bx-ax)*t,az+(bz-az)*t,TOUR_ROAD_WIDTH*.44)).toBe(false);}
    }
    expect(tourRoadDistance(MAIN_LAKE.x,MAIN_LAKE.z)).toBeGreaterThan(TOUR_ROAD_WIDTH*.44);
    expect(LAKES.length).toBe(4);
  });
  it('matches marked relative footprints and north gate sports layout',()=>{
    const h=CAMPUS_BLOCKS.filter(b=>b.kind==='haiqin'),food=kind('canteen'),music=kind('music'),yin=LAKES.find(p=>p.id==='yinhu')!;
    for(let i=1;i<h.length;i++)expect(h[i]!.z).toBeGreaterThan(h[i-1]!.z);
    expect(h[0]!.width/h[0]!.depth).toBeGreaterThan(2);
    expect(h[3]!.depth).toBeGreaterThan(h[3]!.width);
    expect(food.x).toBeLessThan(h[4]!.x);
    expect(food.z).toBeLessThan(h[5]!.z);expect(food.z).toBeGreaterThan(h[3]!.z);
    expect(music.z).toBeGreaterThan(yin.z+yin.rz);expect(Math.abs(music.x-yin.x)).toBeLessThan(music.width/2);
    const sport=kind('sports'),ten=kind('tennis'),gym=kind('gym'),statue=kind('statue');
    expect(sport.x).toBeLessThan(ten.x);expect(ten.x).toBeLessThan(gym.x);
    expect(ten.x).toBeGreaterThan(statue.x);expect(ten.z).toBeLessThan(gym.z);expect(sport.z).toBeLessThan(statue.z);
    expect(CAMPUS_BLOCKS.filter(b=>b.kind==='hanlin-annex').length).toBe(3);
  });
  it('renders unique courtyard, octagonal and circular structures plus actual lake layers',()=>{
    const world=createCampusWorld(),h=CAMPUS_BLOCKS.filter(b=>b.kind==='haiqin');
    const shapes=h.map(b=>world.getObjectByName(b.id)?.userData.planShape);
    expect(new Set(shapes).size).toBe(6);
    expect(world.getObjectByName(kind('music').id)?.userData.planShape).toBe('white-oval-concert-hall');
    expect(world.getObjectByName(kind('gym').id)?.userData.planShape).toBe('irregular-gym-roof');
    expect(world.getObjectByName(kind('tennis').id)?.userData.planShape).toBe('tennis-court-bank');
    expect(world.getObjectByName(kind('pool').id)?.userData.planShape).toBe('two-outdoor-pools');
    expect(world.getObjectByName('main-lake-layer-2')).toBeDefined();
    expect(world.getObjectByName('main-lake-shoreline')).toBeDefined();
    disposeScene(world);
  });
});
