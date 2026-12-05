import { describe,it,expect } from 'vitest';
import * as THREE from 'three';
import { FOLD_WORKSHOP,FOLD_VALLEY,SYSU_ZHUHAI,inFoldZone } from '../src/world/TrackData';
import { buildTrack,createTrackMeshes,trackSurface } from '../src/world/TrackBuilder';
import { FoldTrack,foldProfile,foldLevel } from '../src/world/FoldTrack';
import { generateObstacles } from '../src/world/Obstacles';
import { PaperInteractions } from '../src/world/PaperInteractions';
import { disposeScene } from '../src/world/disposeScene';
describe('dynamic paper folds',()=>{
  it('has continuous profile and stays separate from campus and the original valley',()=>{
    const z=FOLD_WORKSHOP.folds![0]!;
    expect(foldProfile(z.center,z)).toBeCloseTo(1);
    for(const u of [.12,.88,1])expect(Math.abs(foldProfile(z.center+z.halfWidth*(u-.0001),z)-foldProfile(z.center+z.halfWidth*(u+.0001),z))).toBeLessThan(.001);
    expect(foldLevel(9)).toBeCloseTo(.5);expect(foldLevel(12)).toBe(1);
    expect(FOLD_VALLEY.folds).toBeUndefined();expect(SYSU_ZHUHAI.folds).toBeUndefined();
  });
  it('keeps projection, surface, rendered road and reference progress in sync',()=>{
    const t=buildTrack(FOLD_WORKSHOP),roads=createTrackMeshes(t),fold=new FoldTrack(t,roads);
    const i=190,s=t.samples[i]!,base=s.position.y,length=t.length;
    for(let k=0;k<100;k++)fold.step(.1,[]);
    fold.syncVisuals();
    expect(s.position.y).toBeCloseTo(base+4.4,3);
    const projected=t.project(s.position,i);expect(trackSurface(projected,t.def.width/2,0,0).height).toBeCloseTo(s.position.y);
    const road=roads.getObjectByName('paper-road') as THREE.Mesh;
    expect(road.geometry.getAttribute('position').getY(i*2)).toBeCloseTo(s.position.y+.025,4);
    expect(t.length).toBe(length);
    disposeScene(roads);disposeScene(fold.root);
  });
  it('holds a moving hinge while occupied, then resumes, and reserves the fold zone from obstacles',()=>{
    const t=buildTrack(FOLD_WORKSHOP),roads=createTrackMeshes(t),fold=new FoldTrack(t,roads);
    for(let k=0;k<90;k++)fold.step(.1,[t.length*.19]);
    expect(fold.levels[0]).toBe(0);
    for(let k=0;k<25;k++)fold.step(.1,[]);
    expect(fold.levels[0]).toBeGreaterThan(.95);
    for(const o of generateObstacles(t,123))expect(inFoldZone(t.def,o.alongS/t.length,.009)).toBe(false);
    disposeScene(roads);disposeScene(fold.root);
  });
  it('creates bounded non-solid roadside interactions and leaves campus unchanged',()=>{
    const track=buildTrack(FOLD_WORKSHOP),world=new PaperInteractions(track,true,12);
    expect(world.count).toBeGreaterThan(20);expect(world.count).toBeLessThanOrEqual(90);
    expect(world.root.children.every(x=>x instanceof THREE.InstancedMesh)).toBe(true);
    const mesh=world.root.getObjectByName('paper-interaction-plane') as THREE.InstancedMesh;
    const before=new THREE.Matrix4();mesh.getMatrixAt(0,before);
    const v=new THREE.Vector3().setFromMatrixPosition(before);
    world.update(.2,[{x:v.x,z:v.z,y:v.y,speed:20}]);
    const after=new THREE.Matrix4();mesh.getMatrixAt(0,after);expect(after.elements[13]).toBeGreaterThan(before.elements[13]);
    world.update(1,[],undefined,true);mesh.getMatrixAt(0,after);expect(after.elements[13]).toBeCloseTo(before.elements[13]);
    const campus=new PaperInteractions(buildTrack(SYSU_ZHUHAI),true,12);expect(campus.count).toBe(0);
    disposeScene(world.root);disposeScene(campus.root);
  });
});
