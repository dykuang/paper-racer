import { describe,it,expect } from 'vitest';
import { advanceTour,canTourDrive,onTourRoad,interpolateTour,TOUR_FIXED } from '../src/world/campus/CampusDrive';
import { tourRoadDistance,TOUR_ROAD_WIDTH,TOUR_ROADS,TOUR_TOP_SPEED,tourSpawn,withinTourBounds } from '../src/world/campus/CampusTourData';
import { insideEnvironment,hitsTree } from '../src/world/campus/CampusEnvironmentData';
import { insideLandmark } from '../src/world/campus/CampusLandmarkData';
import { createVehicleState } from '../src/vehicle/Vehicle';
import { getCar } from '../src/vehicle/carData';
import { CampusReveal,popProgress,createTourShadows } from '../src/world/campus/CampusVisuals';
import { createCampusWorld } from '../src/world/campus/CampusWorld';
import { disposeScene } from '../src/world/disposeScene';
import * as THREE from 'three';

describe('campus M4',()=>{
  it('spatial grid agrees with exhaustive road and collision checks',()=>{
    let seed=152;
    for(let i=0;i<1800;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;const x=seed/4294967296*2100-1000;
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;const z=seed/4294967296*1400-700;
      expect(onTourRoad(x,z)).toBe(tourRoadDistance(x,z)<=TOUR_ROAD_WIDTH*.44);
      expect(canTourDrive(x,z)).toBe(withinTourBounds(x,z)&&!insideLandmark(x,z,1.7)&&!insideEnvironment(x,z,1.7)&&!hitsTree(x,z,1.2));
    }
    for(const road of TOUR_ROADS)for(const [x,z] of road)expect(onTourRoad(x,z)).toBe(true);
  });
  it('uses the full vehicle steering curve and separate speed governor',()=>{
    const spec=getCar('paper-dart'),p=tourSpawn();
    let v=createVehicleState(p.x,p.z,p.yaw);
    const input={steer:0,throttle:1,brake:0,handbrake:false};
    for(let i=0;i<480;i++)v=advanceTour(v,input,spec,1);
    expect(v.speed).toBeGreaterThan(0);expect(v.speed).toBeLessThanOrEqual(TOUR_TOP_SPEED/3.6);
    const a=advanceTour(v,{...input,steer:.6},spec,1,TOUR_FIXED);
    expect(a.steering).toBeGreaterThan(v.steering);
    expect(interpolateTour(v,a,.5).x).toBeCloseTo((v.x+a.x)/2);
    const yaw=interpolateTour({...v,yaw:Math.PI-.1},{...a,yaw:-Math.PI+.1},.5).yaw;
    expect(yaw).toBeCloseTo(Math.PI);
  });
  it('unfolds and restores the exact upright transform and disposes shadows',()=>{
    const world=createCampusWorld(),reveal=new CampusReveal(world);
    const arch=world.getObjectByName('landmark-rainbow')!;
    const original=arch.rotation.x;
    reveal.replay();expect(arch.rotation.x).toBeLessThan(original);
    reveal.update(4);expect(reveal.active).toBe(false);expect(arch.rotation.x).toBe(original);
    expect(popProgress(0,1)).toBe(0);expect(popProgress(2,1)).toBe(1);
    const shadow=createTourShadows('medium'),root=new THREE.Group();root.add(world,shadow.group,shadow.car);
    expect(shadow.group.children.length).toBe(1);
    disposeScene(root);
  });
});
