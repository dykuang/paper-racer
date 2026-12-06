import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {GARDEN_DETAILS,createGardenDetails,createSportsTerrace} from '../src/world/campus/CampusLandscape';
import {SPORTS_ELEVATION,SPORTS_FIELD,SPORTS_APRON,BASKETBALL_ELEVATION,fieldElevation,CAMPUS_BLOCKS,HAIQIN_LAWN,insidePatch,insideEnvironment} from '../src/world/campus/CampusEnvironmentData';
import {TEACH_CLEAR_HEIGHT,insideLandmark} from '../src/world/campus/CampusLandmarkData';
import {TOUR_ROADS,tourRoadDistance} from '../src/world/campus/CampusTourData';
import {canTourDrive,onTourRoad} from '../src/world/campus/CampusDrive';
import {LIFE_ACTORS,lifePose} from '../src/world/campus/CampusLife';
import {createCampusWorld} from '../src/world/campus/CampusWorld';
import {storybookPlan,blockPlan} from '../src/world/campus/styles/StorybookPlan';
import {paperPanels} from '../src/world/campus/styles/PaperMechanisms';
import {disposeScene} from '../src/world/disposeScene';
describe('campus landscape refinements',()=>{
  it('scatters deterministic low grass and flower pockets outside road and solid footprints',()=>{
    expect(GARDEN_DETAILS.filter(x=>x.kind==='grass').length).toBeGreaterThan(80);
    expect(GARDEN_DETAILS.filter(x=>x.kind==='flower').length).toBeGreaterThan(10);
    expect(GARDEN_DETAILS.some(x=>x.kind==='grass'&&insidePatch(HAIQIN_LAWN,x.x,x.z))).toBe(true);
    expect(GARDEN_DETAILS.some(x=>x.kind==='flower'&&insidePatch(HAIQIN_LAWN,x.x,x.z,4))).toBe(false);
    for(const p of GARDEN_DETAILS){expect(p.h).toBeLessThan(1);expect(tourRoadDistance(p.x,p.z)).toBeGreaterThan(8+p.w/2);expect(insideEnvironment(p.x,p.z,p.w/2)).toBe(false);expect(insideLandmark(p.x,p.z,p.w/2+2)).toBe(false);}
    const g=createGardenDetails();expect(g.children.every(c=>c instanceof THREE.InstancedMesh)).toBe(true);expect(g.children.length).toBeLessThanOrEqual(7);disposeScene(g);
    expect(storybookPlan().filter(x=>x.id.startsWith('garden-')).length).toBe(GARDEN_DETAILS.length);
  });
  it('raises terrace, track, goal cards and athletes to the same teaching floor elevation',()=>{
    expect(SPORTS_ELEVATION).toBe(TEACH_CLEAR_HEIGHT);
    const terrace=createSportsTerrace();const bb=new THREE.Box3().setFromObject(terrace);
    expect(bb.min.y).toBeCloseTo(0);expect(bb.max.y).toBeCloseTo(SPORTS_ELEVATION);
    expect(bb.max.x-bb.min.x).toBeCloseTo(SPORTS_FIELD.width+SPORTS_APRON.x*2);expect(bb.max.z-bb.min.z).toBeCloseTo(SPORTS_FIELD.depth+SPORTS_APRON.z*2);
    disposeScene(terrace);
    const world=createCampusWorld(),field=world.getObjectByName(SPORTS_FIELD.id)!;
    expect(field.position.y).toBe(SPORTS_ELEVATION);expect(field.getObjectByName('court-painted-lines')).toBeDefined();disposeScene(world);
    for(const a of LIFE_ACTORS.filter(a=>a.field===SPORTS_FIELD))expect(lifePose(a,3).y).toBeCloseTo(SPORTS_ELEVATION+.2);
    for(const p of blockPlan(SPORTS_FIELD)){expect(p.base).toBe(SPORTS_ELEVATION);const v=new THREE.Vector3(0,0,0).applyMatrix4(paperPanels(p,1)[0]!.matrix);expect(v.y).toBeGreaterThan(SPORTS_ELEVATION);}
    for(const b of CAMPUS_BLOCKS.filter(b=>b!==SPORTS_FIELD))expect(fieldElevation(b)).toBe(b.kind==='court'?BASKETBALL_ELEVATION:0);
  });
  it('does not obstruct any road centreline',()=>{
    for(const road of TOUR_ROADS)for(let i=1;i<road.length;i++){const a=road[i-1]!,b=road[i]!,n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1]));for(let j=0;j<=n;j++){const t=j/n,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;expect(onTourRoad(x,z)&&canTourDrive(x,z)).toBe(true);}}
  });
  it('creates a volumetric statue with fine features and layered storybook counterpart',()=>{
    const b=CAMPUS_BLOCKS.find(b=>b.kind==='statue')!,w=createCampusWorld(),statue=w.getObjectByName(b.id)!;
    for(const name of ['sun-statue-sculpture','statue-head','statue-nose','statue-eye-1','statue-right-hand','statue-jacket-lapel-1','statue-inscription-plaque'])expect(statue.getObjectByName(name)).toBeDefined();
    const figure=statue.getObjectByName('sun-statue-sculpture')!,bb=new THREE.Box3().setFromObject(figure);
    expect(bb.max.z-bb.min.z).toBeGreaterThan(.8);expect(bb.max.y).toBeLessThanOrEqual(b.height+.1);disposeScene(w);
    const plan=blockPlan(b);expect(plan.filter(x=>x.shape==='statue-profile')).toHaveLength(2);expect(plan.filter(x=>x.shape==='statue')).toHaveLength(1);
    expect(plan.filter(x=>x.shape?.startsWith('statue')).every(x=>x.base===4.5)).toBe(true);
  });
});
