import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildTrack } from '../src/world/TrackBuilder';
import { PAPER_LOOP, FOLD_VALLEY, KRAFT_CANYON, SYSU_ZHUHAI, TUTORIAL_TRACK } from '../src/world/TrackData';
import { createBiomeGround, createBiomeScenery, islandBounds, planBiomeScenery, trackBiome } from '../src/world/BiomeScenery';
import { disposeScene } from '../src/world/disposeScene';
import { paperCacheSize } from '../src/world/PaperMaterial';
describe('dedicated paper biomes', () => {
  for (const [def, biome, landmarks] of [
    [PAPER_LOOP,'island',['palm','lighthouse','hut']],
    [FOLD_VALLEY,'forest',['pine','birch','hill','cabin']],
    [KRAFT_CANYON,'canyon',['mesa','arch','cactus','boulder']],
  ] as const) {
    it(biome+' is deterministic and clear of all road shoulders',()=>{
      const track=buildTrack(def), plan=planBiomeScenery(track);
      expect(trackBiome(def.id)).toBe(biome);
      expect(plan).toEqual(planBiomeScenery(track));
      expect(plan.length).toBeGreaterThan(40);
      for(const kind of landmarks)expect(plan.some(p=>p.kind===kind)).toBe(true);
      for(const p of plan){
        const point=track.project(new THREE.Vector3(p.x,0,p.z)).position;
        expect(Math.hypot(p.x-point.x,p.z-point.z)).toBeGreaterThanOrEqual(def.width/2+12+p.radius);
        for(const q of plan)if(q!==p)expect(Math.hypot(q.x-p.x,q.z-p.z)).toBeGreaterThanOrEqual(q.radius+p.radius);
      }
    });
    it(biome+' batches paper geometry and disposes shared textures',()=>{
      const baseline=paperCacheSize(), track=buildTrack(def);
      const root=createBiomeScenery(track)!;
      expect(root.name).toBe('biome-'+biome);
      expect(root.children.length).toBeLessThan(80);
      expect(root.children.every(c=>c instanceof THREE.InstancedMesh)).toBe(true);
      const ground=createBiomeGround(track);
      if(ground)root.add(ground);
      disposeScene(root);expect(paperCacheSize()).toBe(baseline);
    });
  }
  it('keeps the road inside the island and leaves other ground systems untouched',()=>{
    const track=buildTrack(PAPER_LOOP), island=islandBounds(track);
    for(const s of track.samples)expect(Math.hypot((s.position.x-island.x)/island.rx,(s.position.z-island.z)/island.rz)+(track.def.width/2+12)/Math.min(island.rx,island.rz)).toBeLessThan(.89);
    const root=createBiomeGround(track)!;
    expect(root.getObjectByName('paper-sea')).toBeTruthy();
    expect(root.getObjectByName('island-land')).toBeTruthy();
    disposeScene(root);
    for(const def of [SYSU_ZHUHAI,TUTORIAL_TRACK]){
      const track=buildTrack(def);
      expect(planBiomeScenery(track)).toEqual([]);
      expect(createBiomeScenery(track)).toBeUndefined();
      expect(createBiomeGround(track)).toBeUndefined();
    }
  });
});
