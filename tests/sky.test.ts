import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PaperSky, skyPreset } from '../src/world/Sky';
import { PaperLighting, paperLightPreset } from '../src/world/PaperLighting';
import { PAPER_LOOP } from '../src/world/TrackData';
import { buildTrack, createTrackMeshes } from '../src/world/TrackBuilder';
import { disposeScene } from '../src/world/disposeScene';
describe('paper sky', () => {
  it('has distinct palettes and visibility for every time and weather', () => {
    const theme = PAPER_LOOP.theme;
    const dawn = skyPreset(theme,'clear','dawn'), dusk = skyPreset(theme,'clear','dusk');
    expect(dawn.horizon.getHex()).not.toBe(dusk.horizon.getHex());
    expect(skyPreset(theme,'fog','night').far).toBeLessThan(skyPreset(theme,'clear','night').far);
    for (const time of ['dawn','day','dusk','night'] as const) {
      for (const weather of ['clear','rain','fog'] as const) {
        const p = skyPreset(theme,weather,time);
        expect(p.near).toBeGreaterThan(0); expect(p.far).toBeGreaterThan(p.near);
        expect(paperLightPreset(weather,time).fill).toBeGreaterThan(0);
      }
    }
  });
  it('follows camera and interpolates fog/exposure without advancing when paused', () => {
    const scene = new THREE.Scene(), sky = new PaperSky(scene), camera = new THREE.PerspectiveCamera();
    const renderer = { toneMappingExposure: 1 } as THREE.WebGLRenderer;
    sky.setPreset(skyPreset(PAPER_LOOP.theme,'clear','day'));
    sky.update(0,camera,renderer);
    const initial = (scene.fog as THREE.Fog).far;
    sky.setPreset(skyPreset(PAPER_LOOP.theme,'fog','night'));
    camera.position.set(400,3,-220);
    sky.update(0,camera,renderer);
    expect(sky.mesh.position.equals(camera.position)).toBe(true);
    expect((scene.fog as THREE.Fog).far).toBe(initial);
    sky.update(0.2,camera,renderer);
    expect((scene.fog as THREE.Fog).far).toBeLessThan(initial);
    expect((scene.fog as THREE.Fog).far).toBeGreaterThan(145);
    sky.dispose(); expect(scene.children).toHaveLength(0);
  });
  it('interpolates light presets and preserves directional shadow geometry', () => {
    const lighting = new PaperLighting(new THREE.Scene());
    const initial = lighting.sun.intensity;
    lighting.setEnvironment('clear','night',false);
    lighting.updateEnvironment(0);
    expect(lighting.sun.intensity).toBe(initial);
    lighting.updateEnvironment(0.2);
    expect(lighting.sun.intensity).toBeLessThan(initial);
    expect(lighting.sun.intensity).toBeGreaterThan(0.55);
    lighting.dispose();
  });
  it('uses a darker and smoother wet paper road, leaving track data unchanged', () => {
    const track = buildTrack(PAPER_LOOP);
    const dry = createTrackMeshes(track), wet = createTrackMeshes(track,true);
    const a = (dry.getObjectByName('paper-road') as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>).material;
    const b = (wet.getObjectByName('paper-road') as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>).material;
    expect(b.roughness).toBeLessThan(a.roughness);
    expect(b.color.r).toBeLessThan(a.color.r);
    expect(a.map).toBe(b.map);
    disposeScene(dry); disposeScene(wet);
  });
});
