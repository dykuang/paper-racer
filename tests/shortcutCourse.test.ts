import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {buildTrack,createTrackMeshes} from '../src/world/TrackBuilder';
import {FOLD_WORKSHOP,FOLD_VALLEY,SYSU_ZHUHAI} from '../src/world/TrackData';
import {planShortcuts,projectShortcut,nearShortcut} from '../src/world/ShortcutRoutes';
import {ShortcutCourse} from '../src/world/ShortcutCourse';
import {FoldTrack} from '../src/world/FoldTrack';
import {createVehicleState} from '../src/vehicle/Vehicle';
import {RaceSession} from '../src/game/RaceSession';
import {createCarModel} from '../src/vehicle/CarModel';
import {PAPER_DART} from '../src/vehicle/carData';
import {paperDamage} from '../src/vehicle/PaperDamage';
import {disposeScene} from '../src/world/disposeScene';
describe('paper shortcut routes',()=>{
  it('creates shorter physical branches with matched endpoints and monotone reference progress',()=>{
    const track=buildTrack(FOLD_WORKSHOP),plans=planShortcuts(track);
    expect(plans).toHaveLength(2);
    for(const p of plans){
      const a=track.samples[Math.round(p.start*1000)]!,b=track.samples[Math.round(p.end*1000)]!;
      expect(p.samples[0]!.position.distanceTo(a.position)).toBeLessThan(.001);
      expect(p.samples.at(-1)!.position.distanceTo(b.position)).toBeLessThan(.001);
      expect(p.length).toBeLessThan(b.distance-a.distance-5);
      let previous=p.start-.001;
      for(const sample of p.samples){
        const q=projectShortcut(track,p,sample.position);expect(q.alongT).toBeGreaterThanOrEqual(previous-1e-6);previous=q.alongT;
      }
      expect(previous).toBeCloseTo(p.end);expect(nearShortcut(track,p.samples[20]!.position.x,p.samples[20]!.position.z)).toBe(true);
    }
    expect(planShortcuts(buildTrack(FOLD_VALLEY))).toEqual([]);expect(planShortcuts(buildTrack(SYSU_ZHUHAI))).toEqual([]);
  });
  it('opens bridge only after forward main road trigger and preserves it',()=>{
    const t=buildTrack(FOLD_WORKSHOP),c=new ShortcutCourse(t);
    c.step(2,.05,false,25);expect(c.isOpen('bridge')).toBe(false);
    c.step(.2,.05,true,20);expect(c.isOpen('bridge')).toBe(false);
    c.step(1.1,.08,true,20);expect(c.isOpen('bridge')).toBe(true);
    c.step(100,.9,true,0);expect(c.isOpen('bridge')).toBe(true);expect(c.isOpen('hidden')).toBe(false);
    disposeScene(c.root);
  });
  it('does not select a closed or remote branch and permits progressive checkpoint scoring',()=>{
    const t=buildTrack(FOLD_WORKSHOP),c=new ShortcutCourse(t),p=planShortcuts(t)[0]!;
    const sample=p.samples[Math.floor(p.samples.length*.5)]!;
    const state={...createVehicleState(sample.position.x,sample.position.z,Math.atan2(-sample.tangent.x,-sample.tangent.z)),speed:15};
    c.advance(state,state,sample.position.y,Math.round(p.start*1000));expect(c.activeKind).toBeUndefined();
    c.step(2,.05,true,20);
    const start=t.samples[Math.round(p.start*1000)]!;
    let previous={...createVehicleState(start.position.x,start.position.z,Math.atan2(-start.tangent.x,-start.tangent.z)),speed:15},hint=Math.round(p.start*1000);
    const race=new RaceSession(1);race.update(.10,0);
    let selected=false;
    for(const s of p.samples){
      const next={...createVehicleState(s.position.x,s.position.z,Math.atan2(-s.tangent.x,-s.tangent.z)),speed:15};
      const r=c.advance(previous,next,s.position.y,hint);hint=r.projection.index;previous=r.vehicle;
      if(c.activeKind)selected=true;
      race.update(r.projection.alongT,.05,r.onRoute);
    }
    expect(selected).toBe(true);expect(race.snapshot().nextCheckpoint).toBe(3);expect(race.snapshot().penaltyTime).toBe(0);
    disposeScene(c.root);
  });
  it('opens the hidden trail only after a local forward fence impact and reveals it on the map',()=>{
    const t=buildTrack(FOLD_WORKSHOP),c=new ShortcutCourse(t),p=planShortcuts(t)[1]!;
    const state=(sample:typeof p.samples[number],speed:number)=>({...createVehicleState(sample.position.x,sample.position.z,Math.atan2(-sample.tangent.x,-sample.tangent.z)),speed});
    let prev=state(p.samples[0]!,10),hint=Math.round(p.start*1000);
    const middle=p.samples[Math.floor(p.samples.length*.7)]!;
    c.advance(state(middle,15),state(middle,15),middle.position.y,hint);
    expect(c.isOpen('hidden')).toBe(false);expect(c.activeKind).toBeUndefined();
    let selected=false,blocked=false,torn=false;
    for(const sample of p.samples){
      const result=c.advance(prev,state(sample,3),sample.position.y,hint);
      if(c.activeKind)selected=true;
      if(result.vehicle.speed===0){
        blocked=true;
        expect(c.isOpen('hidden')).toBe(false);
        const reset=c.resetProjection()!;
        expect(reset.fraction).toBeLessThan(.29);
        // Run up to the gate again from the backed-off recovery point.
        prev=result.vehicle;hint=result.projection.index;
        for(const approach of p.samples.filter(s=>s.distance>reset.fraction*p.length&&s.distance<=sample.distance+.1)){
          const hit=c.advance(prev,state(approach,10),approach.position.y,hint);
          prev=hit.vehicle;hint=hit.projection.index;
          if(hit.tear>0){torn=true;break;}
        }
        expect(torn).toBe(true);expect(c.isOpen('hidden')).toBe(true);break;
      }
      prev=result.vehicle;hint=result.projection.index;
    }
    expect(selected&&blocked&&torn).toBe(true);
    expect(c.mapRoutes.find(r=>r.hidden)?.open).toBe(true);
    c.step(2,.65,false,10);c.syncVisuals();
    expect(c.root.getObjectByName('tearable-fence-panel')?.parent?.visible).toBe(false);
    disposeScene(c.root);
  });
  it('triggers jump on approach, not while waiting or driving backwards',()=>{
    const t=buildTrack(FOLD_WORKSHOP),road=createTrackMeshes(t),fold=new FoldTrack(t,road);
    fold.step(15,[]);expect(fold.levels[1]).toBe(0);
    fold.triggerJump(t.length*.38,-10);fold.step(3,[]);expect(fold.levels[1]).toBe(0);
    fold.triggerJump(t.length*.38,20);fold.step(2,[]);expect(fold.levels[1]).toBeCloseTo(1);
    disposeScene(road);disposeScene(fold.root);
  });
  it('accumulates local mesh folds without changing wheel geometry',()=>{
    const model=createCarModel(PAPER_DART),d=paperDamage(model);
    const body=model.root.getObjectByName('body') as THREE.Mesh;
    const before=Array.from(body.geometry.getAttribute('position').array);
    const wheels=Array.from(model.wheels[0]!.geometry.getAttribute('position').array);
    d.impact(2,0,1);expect(d.amount).toBe(0);
    d.impact(15,0,1);expect(d.amount).toBeGreaterThan(0);
    expect(Array.from(body.geometry.getAttribute('position').array)).not.toEqual(before);
    expect(Array.from(model.wheels[0]!.geometry.getAttribute('position').array)).toEqual(wheels);
    for(let i=0;i<20;i++)d.impact(40,0,1);expect(d.amount).toBe(1);
    disposeScene(model.root);
  });
});
