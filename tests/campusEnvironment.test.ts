import { describe,it,expect } from 'vitest';
import { CAMPUS_BLOCKS, CAMPUS_TREES, ENVIRONMENT_POINTS, HILLS, LAKES, insideEnvironment, hitsTree, shoreLine } from '../src/world/campus/CampusEnvironmentData';
import { TOUR_ROADS, tourRoadDistance, TOUR_BOUNDS } from '../src/world/campus/CampusTourData';
import { createCampusWorld } from '../src/world/campus/CampusWorld';
import { disposeScene } from '../src/world/disposeScene';
import { paperCacheSize } from '../src/world/PaperMaterial';

describe('campus environment M3',()=>{
  it('includes expanded campus districts, special landmarks, corrected four lakes and mountain relief',()=>{
    expect(CAMPUS_BLOCKS.filter(b=>b.kind==='haiqin')).toHaveLength(6);
    expect(CAMPUS_BLOCKS.filter(b=>b.kind==='dorm')).toHaveLength(13);
    expect(CAMPUS_BLOCKS.filter(b=>b.kind==='hanlin')).toHaveLength(4);
    expect(CAMPUS_BLOCKS.filter(b=>b.kind==='jinyuan')).toHaveLength(2);
    expect(CAMPUS_BLOCKS.filter(b=>b.kind==='court')).toHaveLength(8);
    for(const kind of ['statue','gym','academician','tianqin','music','canteen'])expect(CAMPUS_BLOCKS.filter(b=>b.kind===kind)).toHaveLength(1);
    expect(LAKES).toHaveLength(4);expect(HILLS.length).toBeGreaterThanOrEqual(4);
    expect(CAMPUS_TREES.length).toBeGreaterThan(150);
    expect(insideEnvironment(shoreLine(0)+20,0)).toBe(true);
    for(const p of [...LAKES,...HILLS,...CAMPUS_BLOCKS])expect(insideEnvironment(p.x,p.z)).toBe(true);
  });
  it('preserves complete road centreline and margin clearance',()=>{
    for(const road of TOUR_ROADS)for(let i=1;i<road.length;i++){
      const a=road[i-1]!,b=road[i]!,n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/3);
      for(let j=0;j<=n;j++){
        const t=j/n,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;
        expect(insideEnvironment(x,z,6)).toBe(false);
        expect(hitsTree(x,z,6)).toBe(false);
      }
    }
    for(const t of CAMPUS_TREES)expect(tourRoadDistance(t.x,t.z)).toBeGreaterThanOrEqual(13);
  });
  it('creates and disposes terrain and instanced greenery',()=>{
    const before=paperCacheSize(),world=createCampusWorld();
    expect(world.getObjectByName('campus-terrain')?.children.length).toBeGreaterThan(45);
    expect(world.getObjectByName('campus-districts')?.children.length).toBe(CAMPUS_BLOCKS.length);
    for(const kind of ['statue','gym','academician','tianqin','hanlin','music','canteen']){
      for(const b of CAMPUS_BLOCKS.filter(b=>b.kind===kind)){
        expect(world.getObjectByName(b.id)?.children.length).toBeGreaterThan(5);
        expect(ENVIRONMENT_POINTS.some(p=>p.id===b.id)).toBe(true);
      }
    }
    expect(ENVIRONMENT_POINTS.some(p=>p.name==='海琴3号楼')).toBe(true);
    expect(world.getObjectByName('campus-vegetation')?.children.length).toBeGreaterThan(0);
    expect(TOUR_BOUNDS.maxX).toBeGreaterThan(shoreLine(0));
    disposeScene(world);expect(paperCacheSize()).toBe(before);
  });
});
