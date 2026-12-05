import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createPaperMaterial, generatePaperPixels, paperCacheSize, paperGroundUV, PAPER_SIZE } from '../src/world/PaperMaterial';
import { disposeScene } from '../src/world/disposeScene';
import { createCarModel } from '../src/vehicle/CarModel';
import { PAPER_DART } from '../src/vehicle/carData';
import { buildTrack, createTrackMeshes, createGround } from '../src/world/TrackBuilder';
import { PAPER_LOOP } from '../src/world/TrackData';
import { createScenery } from '../src/world/Scenery';
describe('procedural paper', () => {
  it('generates deterministic distinct textures', () => {
    const data = generatePaperPixels('cardstock', 7);
    expect(data.length).toBe(PAPER_SIZE * PAPER_SIZE * 4);
    expect(data).toEqual(generatePaperPixels('cardstock', 7));
    expect(data).not.toEqual(generatePaperPixels('cardstock', 8));
    expect(data).not.toEqual(generatePaperPixels('kraft', 7));
  });
  it('shares textures and releases only the final reference', () => {
    const baseline = paperCacheSize();
    const a = createPaperMaterial('kraft', 0xffffff, {}, 123456);
    const b = createPaperMaterial('kraft', 0xaaaaaa, {}, 123456);
    expect(a.map).toBe(b.map);
    expect(a.map?.generateMipmaps).toBe(true);
    let count = 0;
    a.map?.addEventListener('dispose', () => count++);
    a.dispose(); a.dispose();
    expect(count).toBe(0);
    b.dispose(); expect(count).toBe(1);
    expect(paperCacheSize()).toBe(baseline);
  });
  it('maps road UVs in metres', () => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0,2,0,4],3));
    paperGroundUV(geo,'road');
    expect(Array.from(geo.getAttribute('uv').array)).toEqual([0,0,1,2]);
    geo.dispose();
  });
  it('integrates paper on car, road, ground and scenery and releases on restart', () => {
    const baseline = paperCacheSize(), track = buildTrack(PAPER_LOOP);
    for (let i=0;i<3;i++) {
      const group = new THREE.Group(), car = createCarModel(PAPER_DART), road = createTrackMeshes(track), scenery = createScenery(track);
      group.add(car.root, road, scenery, createGround());
      const body = car.root.getObjectByName('body') as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
      expect(body.material.map).toBeTruthy();
      expect(body.geometry.getAttribute('uv').count).toBe(body.geometry.getAttribute('position').count);
      expect((road.getObjectByName('paper-road') as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>).material.map).toBeTruthy();
      expect((scenery.children[0] as THREE.InstancedMesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>).material.map).toBeTruthy();
      disposeScene(group); expect(paperCacheSize()).toBe(baseline);
    }
  });
});
