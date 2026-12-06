import {describe,it,expect} from 'vitest';
import {CAMPUS_BLOCKS,QIN_LAKE,ENVIRONMENT_POINTS,insidePatch} from '../src/world/campus/CampusEnvironmentData';
import {TOUR_ROADS,tourRoadDistance} from '../src/world/campus/CampusTourData';
import {canTourDrive} from '../src/world/campus/CampusDrive';
import {GUIDE_POINTS,STORY_CHAPTERS} from '../src/world/campus/CampusStory';
import {LIFE_ACTORS,lifePose,CampusLife} from '../src/world/campus/CampusLife';
import {createCampusWorld} from '../src/world/campus/CampusWorld';
import {disposeScene} from '../src/world/disposeScene';
import * as THREE from 'three';
describe('M5.1 west district and life',()=>{
  it('preserves marked aerial relative positions and named lake polygon',()=>{
    const t=CAMPUS_BLOCKS.find(b=>b.kind==='tianqin')!,d=CAMPUS_BLOCKS.filter(b=>b.kind==='tongyuan');
    expect(t.x).toBeLessThan(QIN_LAKE.x);expect(t.z).toBeGreaterThan(QIN_LAKE.z);
    expect(QIN_LAKE.rz).toBeGreaterThan(QIN_LAKE.rx);expect(QIN_LAKE.outline!.length).toBeGreaterThan(10);
    expect(insidePatch(QIN_LAKE,QIN_LAKE.x,QIN_LAKE.z)).toBe(true);
    expect(d).toHaveLength(4);expect(d.every(b=>b.z<QIN_LAKE.z-QIN_LAKE.rz)).toBe(true);
    expect(GUIDE_POINTS.some(p=>p.name==='桐园宿舍')).toBe(true);
    expect(STORY_CHAPTERS.some(p=>p.point.id==='district-桐园宿舍')).toBe(true);
    for(const road of TOUR_ROADS)for(let i=1;i<road.length;i++){
      const a=road[i-1]!,b=road[i]!,n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/2);
      for(let j=0;j<=n;j++){const t=j/n;expect(canTourDrive(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t)).toBe(true);}
    }
  });
  it('creates three Tianqin wings, four dorms and separately named lake sheets',()=>{
    const world=createCampusWorld(),t=CAMPUS_BLOCKS.find(b=>b.kind==='tianqin')!;
    expect(world.getObjectByName(t.id)?.children.filter(o=>o.name.startsWith('tianqin-wing-'))).toHaveLength(3);
    expect(world.getObjectByName('qin-lake-layer-2')).toBeDefined();
    expect(world.getObjectByName('main-lake-layer-2')).toBeDefined();
    for(const b of CAMPUS_BLOCKS.filter(b=>b.kind==='tongyuan'))expect(world.getObjectByName(b.id)?.userData.planShape).toBe('tongyuan-flat-roof-bar');
    disposeScene(world);
  });
  it('includes cyclists and all requested field activities; pedestrian trajectories remain outside roads and solids',()=>{
    for(const kind of ['walk','cycle','talk','phone','sit','run','football','basketball','tennis'])expect(LIFE_ACTORS.some(a=>a.kind===kind)).toBe(true);
    for(const a of LIFE_ACTORS.filter(a=>!a.field&&!a.traffic)){
      for(let i=0;i<65;i++){const p=lifePose(a,i*2*Math.PI/64/a.rate);expect(tourRoadDistance(p.x,p.z)).toBeGreaterThanOrEqual(8.49);expect(canTourDrive(p.x,p.z)).toBe(true);}
    }
    const life=new CampusLife(),a=LIFE_ACTORS[0]!;
    life.advance(.05);life.renderNear(new THREE.Vector3(a.origin.x,5,a.origin.z),true);
    expect(life.group.children.some(o=>o instanceof THREE.InstancedMesh&&o.count>0)).toBe(true);
    life.setVisible(false);expect(life.group.visible).toBe(false);disposeScene(life.group);
  });
});
