import { describe, expect, it } from 'vitest';
import { speedFeedback, slipStrength, shakeStrength, PaperMotion, MARK_LIMIT, SMOKE_LIMIT } from '../src/world/PaperMotion';
import { createVehicleState } from '../src/vehicle/Vehicle';
import { buildTrack } from '../src/world/TrackBuilder';
import { PAPER_LOOP } from '../src/world/TrackData';
import { disposeScene } from '../src/world/disposeScene';
import * as THREE from 'three';
const input={steer:0,throttle:0,brake:0,handbrake:false};
describe('paper motion',()=>{
  it('bounds speed feedback, disables it for reduced motion and reverse',()=>{
    expect(speedFeedback(0,50,0,false)).toBe(0);
    expect(speedFeedback(-30,50,0,false)).toBe(0);
    expect(speedFeedback(50,50,10,true)).toBe(0);
    expect(speedFeedback(50,50,100,false)).toBe(1);
    expect(speedFeedback(40,50,0,false)).toBeGreaterThan(speedFeedback(10,50,0,false));
    expect(shakeStrength(1)).toBe(0);expect(shakeStrength(50)).toBe(1);
  });
  it('emits only with grounded slip and bounds pools on long drives',()=>{
    const vehicle={...createVehicleState(),speed:20,lateralSpeed:4};
    expect(slipStrength(vehicle,input,false)).toBe(0);
    expect(slipStrength({...vehicle,lateralSpeed:0},input,true)).toBe(0);
    expect(slipStrength(vehicle,input,true)).toBeGreaterThan(0);
    const track=buildTrack(PAPER_LOOP),motion=new PaperMotion();
    motion.setQuality('low');
    for(let i=0;i<600;i++){
      const sample=track.samples[i]!;
      motion.update(track,{...vehicle,x:sample.position.x,z:sample.position.z,yaw:Math.atan2(-sample.tangent.x,-sample.tangent.z)},input,true,i,0.05,true);
    }
    const smoke=motion.root.children[0] as THREE.InstancedMesh;
    const marks=motion.root.children[1] as THREE.Mesh;
    expect(smoke.count).toBeLessThanOrEqual(16);expect(smoke.count).toBeLessThanOrEqual(SMOKE_LIMIT);
    expect(marks.geometry.getAttribute('position').count).toBe(MARK_LIMIT*6);
    motion.breakTrail();
    motion.update(track,vehicle,input,false,0,13,false);
    expect(smoke.count).toBe(0);expect(marks.visible).toBe(false);
    disposeScene(motion.root);
  });
});
