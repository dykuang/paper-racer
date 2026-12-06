import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {CAMPUS_BLOCKS,BASKETBALL_TERRACE,BASKETBALL_ELEVATION,SPORTS_FIELD,NORTH_TEACH_RIDGE,insidePatch,MAIN_LAKE,MAIN_LAKE_WATER_Y,fieldElevation} from '../src/world/campus/CampusEnvironmentData';
import {landmark,TEACH_LENGTH} from '../src/world/campus/CampusLandmarkData';
import {TOUR_ROADS,tourRoadDistance} from '../src/world/campus/CampusTourData';
import {DRAGON_BOATS,createLakeFeatures,setPaperDragonBoatProgress} from '../src/world/campus/CampusLakeFeatures';
import {campusGroundHeight} from '../src/world/campus/CampusGround';
import {createCampusWorld} from '../src/world/campus/CampusWorld';
import {teachingRidgeHeight} from '../src/world/campus/CampusTerrain';
import {blockPlan} from '../src/world/campus/styles/StorybookPlan';
import {canTourDrive} from '../src/world/campus/CampusDrive';
import {disposeScene} from '../src/world/disposeScene';
describe('north-facing dragon boats and teaching north ridge',()=>{
  it('keeps the boats parallel north-south on the northern lake, including the whole hull',()=>{
    expect(DRAGON_BOATS).toHaveLength(2);
    expect(DRAGON_BOATS[0].z).toBe(DRAGON_BOATS[1].z);
    expect(Math.abs(DRAGON_BOATS[0].x-DRAGON_BOATS[1].x)).toBeGreaterThan(4);
    for(const p of DRAGON_BOATS){
      expect(Math.cos(p.yaw)).toBeCloseTo(0,8);
      for(const x of [-8,0,8])for(const z of [-1,1]){
        const wx=p.x+x*Math.cos(p.yaw)+z*Math.sin(p.yaw),wz=p.z-x*Math.sin(p.yaw)+z*Math.cos(p.yaw);
        expect(insidePatch(MAIN_LAKE,wx,wz)).toBe(true);
        expect(campusGroundHeight(wx,wz)).toBeLessThan(MAIN_LAKE_WATER_Y);
      }
    }
    const model=createLakeFeatures();for(let i=1;i<=2;i++){
      const b=model.getObjectByName('ruohai-dragon-boat-'+i)!;
      expect(b.getObjectByName('dragon-boat-hull')).toBeDefined();expect(b.getObjectByName('dragon-boat-drum')).toBeDefined();
      expect(b.getObjectByName('dragon-boat-side-scales')).toBeInstanceOf(THREE.InstancedMesh);
    }disposeScene(model);
  });
  it('uses rigid bottom-edge hinges on each paper dragon boat',()=>{
    const root=createLakeFeatures(true);
    for(let i=1;i<=2;i++){
      const b=root.getObjectByName('ruohai-dragon-boat-'+i)!;
      expect(b.userData.paperDragonBoat).toBe(true);
      const hinge=b.getObjectByName('dragon-boat-head-hinge')!,pos=hinge.position.clone();
      setPaperDragonBoatProgress(b,0);expect(Math.abs(hinge.rotation.x)).toBeCloseTo(Math.PI/2);
      setPaperDragonBoatProgress(b,.5);expect(Math.abs(hinge.rotation.x)).toBeGreaterThan(0);expect(Math.abs(hinge.rotation.x)).toBeLessThan(Math.PI/2);
      setPaperDragonBoatProgress(b,1);expect(hinge.rotation.x).toBeCloseTo(0);expect(hinge.position.equals(pos)).toBe(true);expect(hinge.scale.toArray()).toEqual([1,1,1]);
    }disposeScene(root);
  });
  it('aligns all eight basketball long axes with teaching and keeps their rotated footprints on the terrace',()=>{
    const teach=landmark('teaching'),courts=CAMPUS_BLOCKS.filter(b=>b.kind==='court');
    expect(courts).toHaveLength(8);expect(new Set(courts.map(c=>c.x)).size).toBe(2);expect(new Set(courts.map(c=>c.z)).size).toBe(4);
    for(const c of courts){
      expect(Math.cos(c.yaw-teach.yaw)).toBeCloseTo(1,8);
      expect(c.width).toBeGreaterThan(c.depth);
      for(const u of [-1,1])for(const v of [-1,1]){
        const x=c.x+u*c.width/2*Math.cos(c.yaw)+v*c.depth/2*Math.sin(c.yaw),z=c.z-u*c.width/2*Math.sin(c.yaw)+v*c.depth/2*Math.cos(c.yaw);
        expect(insidePatch(BASKETBALL_TERRACE,x,z)).toBe(true);
      }
      expect(fieldElevation(c)).toBe(BASKETBALL_ELEVATION);
      expect(blockPlan(c).every(g=>g.base===BASKETBALL_ELEVATION)).toBe(true);
    }
  });
  it('places the Liyuan dining hall and surrounding ridge without blocking tour roads',()=>{
    const teach=landmark('teaching'),food=CAMPUS_BLOCKS.find(b=>b.kind==='lifood')!;
    const hill=(id:string)=>NORTH_TEACH_RIDGE.find(p=>p.id===id)!;
    expect(food.z+food.depth/2).toBeLessThan(BASKETBALL_TERRACE.z-BASKETBALL_TERRACE.rz);
    expect(hill('court-slope').x).toBeGreaterThan(BASKETBALL_TERRACE.x+BASKETBALL_TERRACE.rx);
    expect(hill('court-slope').x).toBeLessThan(teach.x);
    expect(hill('li-north').z).toBeLessThan(food.z);
    expect(hill('li-east').x).toBeGreaterThan(food.x);
    expect(hill('teach-north').z).toBeLessThan(teach.z-TEACH_LENGTH/2);
    expect(hill('sport-north').z).toBeLessThan(SPORTS_FIELD.z-SPORTS_FIELD.depth/2);
    for(const p of NORTH_TEACH_RIDGE){expect(teachingRidgeHeight(p.x,p.z)).toBeGreaterThan(0);expect(tourRoadDistance(p.x,p.z)).toBeGreaterThan(10);}
    for(const road of TOUR_ROADS)for(let i=1;i<road.length;i++){
      const a=road[i-1]!,b=road[i]!,n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/3));
      for(let j=0;j<=n;j++){const t=j/n,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;expect(canTourDrive(x,z)).toBe(true);expect(teachingRidgeHeight(x,z)).toBe(0);}
    }
    const world=createCampusWorld();expect(world.getObjectByName(food.id)?.userData.planShape).toBeTruthy();expect(world.getObjectByName('teaching-north-connected-ridge')).toBeDefined();disposeScene(world);
  });
});
