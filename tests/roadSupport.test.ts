import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {buildTrack,createTrackMeshes,recoveryProjection} from '../src/world/TrackBuilder';
import {FOLD_WORKSHOP} from '../src/world/TrackData';
import {FoldTrack} from '../src/world/FoldTrack';
import {mainRoadSupport,ribbonSupport,wheelSupportLift} from '../src/world/RoadSupport';
import {planShortcuts} from '../src/world/ShortcutRoutes';
import {ShortcutCourse} from '../src/world/ShortcutCourse';
import {chooseRecovery} from '../src/game/VehicleRecovery';
import {createCarModel} from '../src/vehicle/CarModel';
import {PAPER_DART} from '../src/vehicle/carData';
import {disposeScene} from '../src/world/disposeScene';
describe('physical road support and recovery',()=>{
  it('matches the raised road triangles, including an offset wheel on a changing fold',()=>{
    const track=buildTrack(FOLD_WORKSHOP),roads=createTrackMeshes(track),fold=new FoldTrack(track,roads);
    fold.step(10,[]);fold.syncVisuals();
    const road=roads.getObjectByName('paper-road') as THREE.Mesh;
    road.updateMatrixWorld();
    const ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
    for(let i=170;i<215;i+=3)for(const side of [-.7,0,.7]){
      const s=track.samples[i]!,p=s.position.clone().lerp(track.samples[i+1]!.position,.37).addScaledVector(s.right,side*track.def.width/2);
      ray.ray.origin.set(p.x,100,p.z);const hits=ray.intersectObject(road);
      expect(hits.length).toBeGreaterThan(0);
      expect(mainRoadSupport(track,p,i)).toBeCloseTo(hits[0]!.point.y-.025,3);
    }
    disposeScene(roads);disposeScene(fold.root);
  });
  it('supports the open bridge but does not invent terrain beyond the deck',()=>{
    const track=buildTrack(FOLD_WORKSHOP),course=new ShortcutCourse(track),plan=planShortcuts(track)[0]!;
    const sample=plan.samples[Math.floor(plan.samples.length*.5)]!;
    expect(course.supportHeight(sample.position)).toBeUndefined();
    course.step(2,.05,true,20);
    expect(course.supportHeight(sample.position)).toBeCloseTo(sample.position.y,5);
    expect(ribbonSupport(plan.samples,plan.width/2,sample.position.clone().addScaledVector(sample.right,25))).toBeUndefined();
    disposeScene(course.root);
  });
  it('chooses a clear recovery lane or backs up instead of spawning inside a blocker',()=>{
    const t=buildTrack(FOLD_WORKSHOP),at=(back:number)=>recoveryProjection(t,.3-back/t.length);
    const origin=at(0).position;
    const result=chooseRecovery(at,t.def.width/2,[{x:origin.x,z:origin.z,y:origin.y,radius:2}]);
    expect(result.clear).toBe(true);expect(result.position.distanceTo(origin)).toBeGreaterThan(2);
    expect(result.projection.alongT).toBeLessThanOrEqual(.3);
  });
  it('lifts the front axle clear of a higher facet during jump landing',()=>{
    const car=createCarModel(PAPER_DART);
    const lift=wheelSupportLift(car.root,car.wheels,p=>p.z<0?.6:0);
    expect(lift).toBeGreaterThan(.5);expect(lift).toBeLessThan(.7);
    car.root.position.y=lift;
    expect(wheelSupportLift(car.root,car.wheels,p=>p.z<0?.6:0)).toBeCloseTo(0);
    disposeScene(car.root);
  });
});
