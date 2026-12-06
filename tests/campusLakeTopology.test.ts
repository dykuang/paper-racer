import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {CAMPUS_BLOCKS,HILLS,LAKES,MAIN_LAKE,MAIN_LAKE_WATER_Y,LIBRARY_SOUTH_LAKE,RONGYUAN_WEST_HILL,insidePatch,planPoint} from '../src/world/campus/CampusEnvironmentData';
import {LAKE_BRIDGE,DRAGON_BOATS,bridgeDeckY,createLakeFeatures} from '../src/world/campus/CampusLakeFeatures';
import {TOUR_ROADS,tourRoadDistance,tourSpawn} from '../src/world/campus/CampusTourData';
import {landmark} from '../src/world/campus/CampusLandmarkData';
import {canTourDrive,onTourRoad} from '../src/world/campus/CampusDrive';
import {AUTO_GRAPH,planCampusTour} from '../src/world/campus/CampusAutoRoute';
import {campusGroundHeight} from '../src/world/campus/CampusGround';
import {createCampusWorld} from '../src/world/campus/CampusWorld';
import {disposeScene} from '../src/world/disposeScene';
describe('corrected connected lake and hill layout',()=>{
  it('extends the main lake to the northwest of Ruohai dining and west of Haiqin six, removing fictitious roads',()=>{
    const food=CAMPUS_BLOCKS.find(b=>b.kind==='canteen')!,six=CAMPUS_BLOCKS.find(b=>b.kind==='haiqin'&&b.id.endsWith('-6'))!;
    for(const p of [planPoint(965,731),planPoint(951,753),planPoint(940,799)]){
      expect(insidePatch(MAIN_LAKE,p.x,p.z)).toBe(true);
      expect(canTourDrive(p.x,p.z)).toBe(false);expect(onTourRoad(p.x,p.z)).toBe(false);
      expect(campusGroundHeight(p.x,p.z)).toBeLessThan(0);
    }
    expect(insidePatch(MAIN_LAKE,food.x,food.z)).toBe(false);
    expect(insidePatch(MAIN_LAKE,six.x,six.z)).toBe(false);
    expect(MAIN_LAKE.z+MAIN_LAKE.rz).toBeGreaterThan(six.z);
    expect(planCampusTour(tourSpawn().x,tourSpawn().z).reachable).toBe(AUTO_GRAPH.edges.length);
    for(const road of TOUR_ROADS)for(let i=1;i<road.length;i++){
      const a=road[i-1]!,b=road[i]!,n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/2));
      for(let j=0;j<=n;j++){const t=j/n,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;expect(insidePatch(MAIN_LAKE,x,z,6.16)).toBe(false);expect(canTourDrive(x,z)).toBe(true);}
    }
  });
  it('locates the hill between Tongyuan and Rongyuan, and a separate lake beyond the library southern road',()=>{
    const tong=CAMPUS_BLOCKS.filter(b=>b.kind==='tongyuan'),rong=CAMPUS_BLOCKS.filter(b=>b.district==='榕园');
    expect(RONGYUAN_WEST_HILL.x).toBeGreaterThan(Math.max(...tong.map(b=>b.x)));
    expect(RONGYUAN_WEST_HILL.x).toBeLessThan(Math.min(...rong.map(b=>b.x)));
    expect(HILLS).toContain(RONGYUAN_WEST_HILL);expect(RONGYUAN_WEST_HILL.height).toBeGreaterThan(0);
    expect(LAKES.some(p=>insidePatch(p,RONGYUAN_WEST_HILL.x,RONGYUAN_WEST_HILL.z))).toBe(false);
    expect(LAKES).toContain(LIBRARY_SOUTH_LAKE);expect(LIBRARY_SOUTH_LAKE.z-LIBRARY_SOUTH_LAKE.rz).toBeGreaterThan(landmark('library').z+35);
    expect(tourRoadDistance(LIBRARY_SOUTH_LAKE.x,LIBRARY_SOUTH_LAKE.z)).toBeGreaterThan(10);
    expect(canTourDrive(LIBRARY_SOUTH_LAKE.x,LIBRARY_SOUTH_LAKE.z)).toBe(false);
  });
  it('places two dragon boats on the north lake and a raised east-west footbridge, not a vehicle crossing',()=>{
    const b=LAKE_BRIDGE,mid=(b.westX+b.eastX)/2;
    expect(insidePatch(MAIN_LAKE,mid,b.z)).toBe(true);
    expect(insidePatch(MAIN_LAKE,b.westX,b.z)).toBe(false);expect(insidePatch(MAIN_LAKE,b.eastX,b.z)).toBe(false);
    expect(bridgeDeckY(mid)).toBeGreaterThan(MAIN_LAKE_WATER_Y+2);
    expect(canTourDrive(mid,b.z)).toBe(false);
    expect(DRAGON_BOATS).toHaveLength(2);
    for(const p of DRAGON_BOATS){expect(insidePatch(MAIN_LAKE,p.x,p.z)).toBe(true);expect(p.z).toBeLessThan(MAIN_LAKE.z);expect(campusGroundHeight(p.x,p.z)).toBeLessThan(MAIN_LAKE_WATER_Y);}
    const root=createLakeFeatures();
    expect(root.children).toHaveLength(3);
    expect(root.getObjectByName('bridge-deck')).toBeInstanceOf(THREE.InstancedMesh);
    for(let i=1;i<=2;i++)expect(root.getObjectByName('ruohai-dragon-boat-'+i)?.getObjectByName('dragon-boat-dragon-head')).toBeDefined();
    disposeScene(root);
    const world=createCampusWorld();
    expect(world.getObjectByName('ruohai-east-west-footbridge')).toBeDefined();
    expect(world.getObjectByName('library-south-lake-layer-2')).toBeDefined();
    disposeScene(world);
  });
});
