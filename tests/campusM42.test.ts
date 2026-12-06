import {describe,it,expect} from 'vitest';
import {CAMPUS_BLOCKS,LAKES} from '../src/world/campus/CampusEnvironmentData';
import {ROUNDABOUT,NORTH_GATE,NORTH_GATE_ROAD,TEACH_CROSS_X,TEACH_CROSS_Z,hanlinZAt,crossRoadName,TOUR_ROAD_LABELS,tourRoadDistance} from '../src/world/campus/CampusTourData';
import {landmark,TEACH_LENGTH,TEACH_DEPTH,TEACH_CLEAR_HEIGHT,TEACH_PIERS,localPoint} from '../src/world/campus/CampusLandmarkData';
import {canTourDrive,onTourRoad} from '../src/world/campus/CampusDrive';
import {createCampusWorld} from '../src/world/campus/CampusWorld';
import {disposeScene} from '../src/world/disposeScene';

describe('M4.2 named campus topology',()=>{
  const group=(name:string)=>CAMPUS_BLOCKS.filter(b=>b.district===name);
  const kind=(name:string)=>CAMPUS_BLOCKS.find(b=>b.kind===name)!;
  it('preserves the real ground-level passage and names its two sides',()=>{
    expect(crossRoadName(TEACH_CROSS_X-1)).toBe('翰林路');
    expect(crossRoadName(TEACH_CROSS_X+1)).toBe('逸仙大道');
    expect(TOUR_ROAD_LABELS.map(l=>l.name)).toEqual(['翰林路','逸仙大道']);
    expect(TEACH_CLEAR_HEIGHT).toBeGreaterThan(4);
    // Sample continuously across both facades and the entire teaching footprint.
    for(let dx=-TEACH_DEPTH/2-5;dx<=TEACH_DEPTH/2+5;dx++){
      const x=TEACH_CROSS_X+dx,z=TEACH_CROSS_Z+dx*(27/111);
      expect(tourRoadDistance(x,z)).toBeLessThan(6.16);
      expect(onTourRoad(x,z)).toBe(true);expect(canTourDrive(x,z)).toBe(true);
    }
    for(const p of TEACH_PIERS){
      const q=localPoint(landmark('teaching'),p.x,p.z);
      expect(tourRoadDistance(q.x,q.z)).toBeGreaterThanOrEqual(12);
    }
  });
  it('places the lake and concert hall west of teaching, sports field northwest of the statue',()=>{
    const lake=LAKES.find(l=>l.id==='yinhu')!,music=kind('music'),teach=landmark('teaching'),statue=kind('statue'),sports=kind('sports');
    expect(lake.x+lake.rx).toBeLessThan(teach.x-TEACH_DEPTH/2);
    expect(music.z-music.depth/2).toBeGreaterThan(lake.z+lake.rz);
    expect(statue.z).toBeLessThan(ROUNDABOUT.z);
    expect(sports.x).toBeGreaterThan(teach.x+TEACH_DEPTH/2);
    expect(sports.x).toBeLessThan(statue.x);expect(sports.z).toBeLessThan(statue.z);
    expect(sports.z).toBeGreaterThan(teach.z-TEACH_LENGTH/3);
  });
  it('keeps courts, Liyuan, Rongyuan in strict east-west order north of Hanlin',()=>{
    const courts=group('翰林路篮球场'),li=group('荔园'),rong=group('榕园');
    expect(courts.length).toBe(8);
    expect(Math.min(...courts.map(b=>b.x))).toBeGreaterThan(Math.max(...li.map(b=>b.x)));
    expect(Math.min(...li.map(b=>b.x))).toBeGreaterThan(Math.max(...rong.map(b=>b.x)));
    for(const b of [...courts,...li,...rong])expect(b.z).toBeLessThan(hanlinZAt(b.x));
    const han=group('瀚林楼群');
    for(let i=0;i<han.length;i++){
      const b=han[i]!;expect(b.z-hanlinZAt(b.x)).toBeGreaterThan(0);
      expect(b.z-hanlinZAt(b.x)).toBeGreaterThan(44);
      if(i)expect(b.x).toBeLessThan(han[i-1]!.x);
    }
  });
  it('places the two Jinyuan towers and dining hall on the diagonal east of the sports field',()=>{
    const [west,east]=group('槿园'),food=kind('jinfood'),gym=kind('gym');
    expect(west!.x).toBeGreaterThan(NORTH_GATE.x);expect(east!.x).toBeGreaterThan(west!.x);
    expect(west!.x).toBeGreaterThan(kind('sports').x);expect(west!.z).toBeLessThan(food.z);expect(food.z).toBeLessThan(east!.z);
    expect(food.x).toBeGreaterThan(west!.x);expect(food.x).toBeLessThan(east!.x);
    for(const b of [west!,east!,food])expect(b.z).toBeLessThan(gym.z);
    expect(west!.height).toBeGreaterThan(food.height*3);expect(east!.height).toBeGreaterThan(food.height*3);
    for(const [x,z] of NORTH_GATE_ROAD)expect(canTourDrive(x,z)).toBe(true);
  });
  it('renders sports fields, eight courts, towers, canteen and elevated gate',()=>{
    const world=createCampusWorld();
    for(const b of CAMPUS_BLOCKS.filter(b=>['court','sports','jinyuan','jinfood'].includes(b.kind))){
      expect(world.getObjectByName(b.id)?.userData.planShape).toBeTruthy();
    }
    expect(world.getObjectByName('north-gate-overhead')).toBeDefined();
    expect(world.getObjectByName('teaching-drive-through-lintel')).toBeDefined();
    disposeScene(world);
  });
});
