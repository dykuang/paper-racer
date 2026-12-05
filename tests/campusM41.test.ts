import {describe,it,expect} from 'vitest';
import {CAMPUS_BLOCKS,ENVIRONMENT_POINTS,LAKES} from '../src/world/campus/CampusEnvironmentData';
import {TOUR_ROADS,ROUNDABOUT,avenueZAt,TOUR_ROAD_WIDTH,tourRoadDistance,overviewDistance} from '../src/world/campus/CampusTourData';
import {canTourDrive,onTourRoad} from '../src/world/campus/CampusDrive';
import {introPose,INTRO_DURATION} from '../src/world/campus/CampusIntro';
import {createCampusWorld} from '../src/world/campus/CampusWorld';
import {disposeScene} from '../src/world/disposeScene';
import {pavingPixels} from '../src/world/campus/CampusPaving';

describe('M4.1 campus spatial correction',()=>{
  it('places Haiqin 1/3/4 on the axis and Haiqin 2 by the north avenue edge, with 4 largest',()=>{
    const h=CAMPUS_BLOCKS.filter(b=>b.kind==='haiqin');
    expect(h).toHaveLength(6);
    for(let i=1;i<4;i++){
      expect(h[i]!.z).toBeGreaterThan(h[i-1]!.z);
      if(i!==1)expect((h[i]!.x-h[0]!.x)/(h[i]!.z-h[0]!.z)).toBeCloseTo(-.25,5);
    }
    for(let i=0;i<2;i++)expect(h[i]!.z).toBeLessThan(avenueZAt(h[i]!.x));
    for(let i=2;i<5;i++)expect(h[i]!.z).toBeGreaterThan(avenueZAt(h[i]!.x));
    expect(h[3]!.width*h[3]!.depth).toBe(Math.max(...h.map(b=>b.width*b.depth)));
    expect(h[3]!.height).toBe(Math.max(...h.map(b=>b.height)));
    expect(h[5]!.width).toBeGreaterThan(h[5]!.depth);
    expect(h[5]!.x).toBeLessThan(h[4]!.x);
    expect(h[4]!.z).toBeGreaterThan(h[3]!.z);
    for(let i=1;i<=6;i++)expect(ENVIRONMENT_POINTS.some(p=>p.name==='海琴'+i+'号楼')).toBe(true);
  });
  it('orders Hanlin east to west and puts Ruohai canteen south of its lake',()=>{
    const h=CAMPUS_BLOCKS.filter(b=>b.kind==='hanlin');
    for(let i=1;i<h.length;i++)expect(h[i]!.x).toBeLessThan(h[i-1]!.x);
    const cafeteria=CAMPUS_BLOCKS.find(b=>b.kind==='canteen')!;
    expect(cafeteria.z).toBeGreaterThan(LAKES.find(l=>l.id==='ruohai')!.z);
    expect(CAMPUS_BLOCKS.some(b=>b.kind==='music')).toBe(true);
    expect(CAMPUS_BLOCKS.filter(b=>b.kind==='infill').length).toBeGreaterThanOrEqual(6);
  });
  it('keeps the central island solid and the connected circle drivable',()=>{
    expect(canTourDrive(ROUNDABOUT.x,ROUNDABOUT.z)).toBe(false);
    expect(onTourRoad(ROUNDABOUT.x,ROUNDABOUT.z)).toBe(false);
    for(let i=0;i<32;i++){
      const a=i*Math.PI/16,x=ROUNDABOUT.x+ROUNDABOUT.radius*Math.cos(a),z=ROUNDABOUT.z+ROUNDABOUT.radius*Math.sin(a);
      expect(tourRoadDistance(x,z)).toBeLessThan(TOUR_ROAD_WIDTH*.44);
      expect(onTourRoad(x,z)).toBe(true);expect(canTourDrive(x,z)).toBe(true);
    }
    expect(TOUR_ROADS.some(r=>r.length===33)).toBe(true);
  });
  it('uses a close hold before a medium shot and full-map reveal',()=>{
    for(const aspect of [.6,1.7]){
      expect(introPose(0,aspect).distance).toBeLessThan(overviewDistance(aspect,35)*.24);
      expect(introPose(1,aspect).distance).toBe(introPose(0,aspect).distance);
      expect(introPose(INTRO_DURATION,aspect).distance).toBeCloseTo(overviewDistance(aspect,35));
    }
  });
  it('creates eight separate octagonal wings and textured continuous paving',()=>{
    const world=createCampusWorld(),six=world.getObjectByName('haiqin-海琴楼群-6')!;
    expect(six.userData.planShape).toBe('octagon-with-side-wings');
    expect(six.children.filter(c=>c.name.startsWith('octagonal-wing-'))).toHaveLength(8);
    expect(world.getObjectByName('campus-block-paving')).toBeDefined();
    expect(world.getObjectByName('teaching-roundabout-island')).toBeDefined();
    expect(pavingPixels()[0]).toBeLessThan(pavingPixels()[(4*128+4)*4]!);
    disposeScene(world);
  });
});
