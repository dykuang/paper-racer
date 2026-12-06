import { describe, expect, it } from 'vitest';
import { stepVertical, MIN_JUMP_SPEED, MAX_AIR_TIME, type VerticalState } from '../src/vehicle/VerticalMotion';
import { buildTrack, trackSurface } from '../src/world/TrackBuilder';
import { RACE_TRACKS, SYSU_ZHUHAI } from '../src/world/TrackData';

describe('vertical movement over hills', () => {
  it('never launches slow cars even when the road derivative jumps at a shoulder',()=>{
    for(const speed of [0,1,5,11.9]){
      const state={y:1,speed:6,grounded:true};
      expect(stepVertical(state,0.9,-20,1/120,speed)).toEqual({y:0.9,speed:-20,grounded:true});
    }
  });
  it('requires actual separation and bounds launch impulse and clearance',()=>{
    const state={y:0,speed:20,grounded:true};
    expect(stepVertical(state,0.2,-4,1/120,40).grounded).toBe(true);
    let jump=stepVertical(state,0,-4,1/120,40);
    expect(jump.grounded).toBe(false);
    expect(jump.speed).toBeLessThanOrEqual(4);
    for(let i=0;i<240;i++){
      const ground=-i*0.003;
      jump=stepVertical(jump,ground,-0.36,1/120,40);
      expect(jump.y-ground).toBeLessThanOrEqual(1.350001);
      expect(jump.y).toBeGreaterThanOrEqual(ground-1e-8);
    }
    expect(jump.grounded).toBe(true);
  });
  it('recovers from penetration, invalid airborne state and a surface that keeps dropping',()=>{
    expect(stepVertical({y:-2,speed:-3,grounded:false},1,0,1/120,25)).toEqual({y:1,speed:0,grounded:true});
    expect(stepVertical({y:NaN,speed:NaN,grounded:false},3,0,1/120,0).grounded).toBe(true);
    let air:VerticalState={y:1,speed:3,grounded:false,airTime:0};
    for(let i=0;i<Math.ceil(MAX_AIR_TIME*120)+1;i++)air=stepVertical(air,-i*.08,-9.6,1/120,30);
    expect(air.grounded).toBe(true);
    expect(stepVertical({y:.1,speed:0,grounded:false},0,0,1/120,0).grounded).toBe(true);
  });
  it('stays on the road at low speed, limits fast jumps and allows real crests to launch',()=>{
    let fastJumps=0;
    for(const def of RACE_TRACKS){
      const track=buildTrack(def);
      for(const speed of [5,MIN_JUMP_SPEED-0.1,30,45]){
        let state:VerticalState={y:track.samples[0]!.position.y,speed:0,grounded:true},index=0;
        for(let distance=0;distance<track.length;distance+=speed/120){
          while(index<track.samples.length-2&&track.samples[index+1]!.distance<distance)index++;
          const a=track.samples[index]!,b=track.samples[index+1]!;
          const position=a.position.clone().lerp(b.position,(distance-a.distance)/(b.distance-a.distance));
          const p=track.project(position,index),surface=trackSurface(p,def.width/2,p.tangent.x*speed,p.tangent.z*speed);
          state=stepVertical(state,surface.height,surface.speed,1/120,speed);
          expect(state.y-surface.height).toBeLessThanOrEqual(1.350001);
          expect(state.y).toBeGreaterThanOrEqual(surface.height-1e-8);
          if(speed<MIN_JUMP_SPEED||def.id===SYSU_ZHUHAI.id)expect(state.grounded).toBe(true);
          else if(!state.grounded)fastJumps++;
        }
      }
    }
    expect(fastJumps).toBeGreaterThan(0);
  }, 20000); // Full 120 Hz multi-track sweep; allow slower CI runners.
});
