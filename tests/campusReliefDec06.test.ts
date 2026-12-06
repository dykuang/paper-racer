import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {CAMPUS_BLOCKS,MAIN_LAKE,MAIN_LAKE_WATER_Y,SPORTS_FIELD,SPORTS_ELEVATION,SPORTS_APRON,BASKETBALL_TERRACE,BASKETBALL_ELEVATION,BASKETBALL_APRON,planPoint,insidePatch} from '../src/world/campus/CampusEnvironmentData';
import {RONGYUAN_JUNCTION,NORTH_GATE,TOUR_ROADS,tourRoadDistance} from '../src/world/campus/CampusTourData';
import {campusGroundHeight,campusPitch,archCentreZ,ARCH_WEST_X,ARCH_EAST_X,ARCH_RISE,groundTileVertices} from '../src/world/campus/CampusGround';
import {createSportsTerrace,createBasketballTerrace,slopeElevation} from '../src/world/campus/CampusLandscape';
import {canTourDrive,onTourRoad} from '../src/world/campus/CampusDrive';
import {createCampusWorld} from '../src/world/campus/CampusWorld';
import {disposeScene} from '../src/world/disposeScene';
describe('Jinyuan, Rongyuan and lake relief refinement',()=>{
  it('aligns Jinyuan 1, dining hall and 2 from northwest to southeast, all east of the sports field',()=>{
    const [a,b]=CAMPUS_BLOCKS.filter(b=>b.kind==='jinyuan'),food=CAMPUS_BLOCKS.find(b=>b.kind==='jinfood')!;
    expect(a!.x-a!.width/2).toBeGreaterThan(SPORTS_FIELD.x+SPORTS_FIELD.width/2);
    expect(a!.x).toBeGreaterThan(NORTH_GATE.x);
    expect(food.x).toBeGreaterThan(a!.x);expect(food.x).toBeLessThan(b!.x);
    expect(food.z).toBeGreaterThan(a!.z);expect(food.z).toBeLessThan(b!.z);
    expect((food.z-a!.z)/(food.x-a!.x)).toBeCloseTo((b!.z-a!.z)/(b!.x-a!.x));
    expect(a!.yaw).toBeCloseTo(b!.yaw);
  });
  it('moves Rongyuan plaza next to the north-going three-way junction and out of the vehicle lane',()=>{
    const p=CAMPUS_BLOCKS.find(b=>b.kind==='rong-plaza')!;
    expect(p.x).toBeGreaterThan(planPoint(565,354).x+60);
    expect(Math.hypot(p.x-RONGYUAN_JUNCTION[0],p.z-RONGYUAN_JUNCTION[1])).toBeLessThan(43);
    expect(tourRoadDistance(p.x,p.z)).toBeGreaterThan(p.width/2);
    expect(canTourDrive(...RONGYUAN_JUNCTION)).toBe(true);
  });
  it('uses continuous embankments with flat play surfaces and no hard vertical walls',()=>{
    for(const [w,d,h,a] of [[SPORTS_FIELD.width,SPORTS_FIELD.depth,SPORTS_ELEVATION,SPORTS_APRON],[BASKETBALL_TERRACE.rx*2,BASKETBALL_TERRACE.rz*2,BASKETBALL_ELEVATION,BASKETBALL_APRON]] as const){
      expect(slopeElevation(0,0,w,d,h,a)).toBe(h);
      expect(slopeElevation(0,d/2+a.z*.5,w,d,h,a)).toBeCloseTo(h/2);
      expect(slopeElevation(0,d/2+a.z,w,d,h,a)).toBeCloseTo(0);
    }
    for(const g of [createSportsTerrace(),createBasketballTerrace()]){
      expect(g.getObjectByName(g.name+'-continuous-grass-slope')).toBeDefined();
      expect(new THREE.Box3().setFromObject(g).min.y).toBeCloseTo(0);disposeScene(g);
    }
  });
  it('moves the lake east, recesses it below grade, and creates a gently arched road on its north bank',()=>{
    expect(MAIN_LAKE.x).toBeGreaterThan(planPoint(1000,619).x);
    expect(MAIN_LAKE_WATER_Y).toBeLessThan(0);
    expect(campusGroundHeight(MAIN_LAKE.x,MAIN_LAKE.z)).toBeLessThan(MAIN_LAKE_WATER_Y);
    const mid=(ARCH_WEST_X+ARCH_EAST_X)/2;
    expect(campusGroundHeight(mid,archCentreZ(mid))).toBeCloseTo(ARCH_RISE);
    for(const x of [ARCH_WEST_X,ARCH_EAST_X])expect(campusGroundHeight(x,archCentreZ(x))).toBeCloseTo(0);
    const x=mid+(ARCH_EAST_X-ARCH_WEST_X)/4;
    expect(campusPitch(x,archCentreZ(x),Math.PI/2)).toBeGreaterThan(0);
    expect(campusPitch(mid-(ARCH_EAST_X-ARCH_WEST_X)/4,archCentreZ(mid-(ARCH_EAST_X-ARCH_WEST_X)/4),Math.PI/2)).toBeLessThan(0);
    expect(groundTileVertices(mid-5,archCentreZ(mid)-5,mid+5,archCentreZ(mid)+5).some((v,i)=>i%3===1&&v>2.9)).toBe(true);
    for(const road of TOUR_ROADS)for(let i=1;i<road.length;i++){
      const a=road[i-1]!,b=road[i]!,n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/2));
      for(let j=0;j<=n;j++){const t=j/n,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;if(!onTourRoad(x,z)||!canTourDrive(x,z)||insidePatch(MAIN_LAKE,x,z,6.16))throw Error('blocked road '+x+','+z);}
    }
    const w=createCampusWorld();expect(w.getObjectByName('campus-relief-ground')).toBeDefined();
    const lake=w.getObjectByName('main-lake-layer-2')!;expect(new THREE.Box3().setFromObject(lake).max.y).toBeLessThan(0);
    const road=w.getObjectByName('campus-block-paving')!;expect(new THREE.Box3().setFromObject(road).max.y).toBeGreaterThan(3);
    disposeScene(w);
  });
});
