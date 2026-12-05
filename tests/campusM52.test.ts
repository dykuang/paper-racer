import {describe,it,expect} from 'vitest';
import {CAMPUS_BLOCKS,HAIQIN_LAWN,HANLIN_TREES,CAMPUS_TREES,insidePatch,insideEnvironment} from '../src/world/campus/CampusEnvironmentData';
import {TOUR_ROADS,avenueZAt,hanlinZAt,tourRoadDistance} from '../src/world/campus/CampusTourData';
import {canTourDrive} from '../src/world/campus/CampusDrive';
import {createCampusWorld} from '../src/world/campus/CampusWorld';
import {disposeScene} from '../src/world/disposeScene';

describe('M5.2 Haiqin lawn and Hanlin avenue',()=>{
  it('keeps Haiqin 2 close to the north edge, the lawn south of Yixian and Haiqin 3 further south',()=>{
    const h=CAMPUS_BLOCKS.filter(b=>b.kind==='haiqin'),two=h[1]!,three=h[2]!;
    const gap=avenueZAt(two.x)-two.z;
    expect(gap).toBeGreaterThan(two.depth/2);
    expect(gap-two.depth/2).toBeLessThan(17);
    expect(HAIQIN_LAWN.z).toBeGreaterThan(avenueZAt(HAIQIN_LAWN.x));
    expect(three.z).toBeGreaterThan(HAIQIN_LAWN.z);
    expect(insidePatch(HAIQIN_LAWN,HAIQIN_LAWN.x,HAIQIN_LAWN.z)).toBe(true);
    expect(insideEnvironment(HAIQIN_LAWN.x,HAIQIN_LAWN.z)).toBe(false);
    expect(canTourDrive(HAIQIN_LAWN.x,HAIQIN_LAWN.z)).toBe(true);
    expect(CAMPUS_TREES.some(t=>insidePatch(HAIQIN_LAWN,t.x,t.z,3))).toBe(false);
    for(const b of CAMPUS_BLOCKS)expect(insidePatch(HAIQIN_LAWN,b.x,b.z)).toBe(false);
  });
  it('plants dense rows north and south of Hanlin while preserving the road clearance',()=>{
    for(const side of [-1,1]){
      const trees=HANLIN_TREES.filter(t=>t.side===side);
      expect(trees.length).toBeGreaterThan(12);
      expect(trees.every(t=>side*(t.z-hanlinZAt(t.x))>0)).toBe(true);
      expect(trees[trees.length-1]!.along-trees[0]!.along).toBeGreaterThan(250);
    }
    for(const t of HANLIN_TREES){
      expect(CAMPUS_TREES.includes(t)).toBe(true);
      expect(tourRoadDistance(t.x,t.z)).toBeGreaterThanOrEqual(13);
      expect(insideEnvironment(t.x,t.z,3)).toBe(false);
    }
    for(const road of TOUR_ROADS)for(let i=1;i<road.length;i++){
      const a=road[i-1]!,b=road[i]!,n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/2);
      for(let j=0;j<=n;j++){const t=j/n;expect(canTourDrive(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t)).toBe(true);}
    }
  });
  it('renders the dedicated lawn without changing the vegetation mesh pipeline',()=>{
    const world=createCampusWorld();
    expect(world.getObjectByName('haiqin-open-lawn')).toBeDefined();
    expect(world.getObjectByName('campus-vegetation')).toBeDefined();
    disposeScene(world);
  });
});
