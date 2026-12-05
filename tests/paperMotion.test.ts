import { describe, expect, it } from 'vitest';
import { speedFeedback, slipStrength, shakeStrength, PaperMotion, MARK_LIMIT, MARK_LIFE, SMOKE_LIMIT } from '../src/world/PaperMotion';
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
  it('emits exhaust from a rival independently of grounded wheel slip',()=>{
    const track=buildTrack(PAPER_LOOP), motion=new PaperMotion();
    motion.emitExhaust(0,0,0,0,1);
    motion.update(track,createVehicleState(),input,true,0,0.05,false);
    expect((motion.root.children[0] as THREE.InstancedMesh).count).toBe(1);
    disposeScene(motion.root);
  });
  it('produces real nondegenerate geometry for braking and long frame intervals',()=>{
    const track=buildTrack(PAPER_LOOP),motion=new PaperMotion();
    const s=track.samples[30]!;
    const pose={...createVehicleState(s.position.x,s.position.z,Math.atan2(-s.tangent.x,-s.tangent.z)),speed:25};
    const braking={...input,brake:0.65};
    motion.recordTrail(track,pose,braking,true,30);
    motion.recordTrail(track,{...pose,x:pose.x+s.tangent.x*5,z:pose.z+s.tangent.z*5},braking,true,30);
    motion.update(track,pose,braking,true,30,0.1,true,false);
    expect(motion.visibleMarkCount).toBeGreaterThan(8);
    const mesh=motion.root.getObjectByName('paper-skid-marks') as THREE.Mesh;
    expect(mesh.visible).toBe(true);
    const a=mesh.geometry.getAttribute('position');
    const v=new THREE.Vector3().fromBufferAttribute(a,1).sub(new THREE.Vector3().fromBufferAttribute(a,0));
    expect(v.length()).toBeGreaterThan(0.3);
    expect(mesh.geometry.getAttribute('color').getW(0)).toBeGreaterThan(0.7);
    motion.breakTrail();
    motion.update(track,pose,input,false,30,MARK_LIFE+1,false);
    expect(motion.visibleMarkCount).toBe(0);disposeScene(motion.root);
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
    motion.update(track,vehicle,input,false,0,MARK_LIFE+1,false);
    expect(smoke.count).toBe(0);expect(marks.visible).toBe(false);
    disposeScene(motion.root);
  });
});
