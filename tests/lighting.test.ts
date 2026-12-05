import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PaperLighting, SHADOW_PRESETS, snappedShadowTarget, paperLightPreset } from '../src/world/PaperLighting';
import { ContactShadow, contactAlpha } from '../src/world/ContactShadow';
import { buildTrack, trackSurface } from '../src/world/TrackBuilder';
import { RACE_TRACKS, TUTORIAL_TRACK, resolveRaceTrack } from '../src/world/TrackData';

describe('paper lighting', () => {
  it('keeps the same light-space texel for subpixel movement', () => {
    const back = new THREE.Vector3(60, 90, 40).normalize();
    const right = new THREE.Vector3(0, 1, 0).cross(back).normalize();
    const origin = new THREE.Vector3();
    const target = new THREE.Vector3();
    const texel = 2 * SHADOW_PRESETS.medium.halfExtent / SHADOW_PRESETS.medium.mapSize;
    snappedShadowTarget(right.clone().multiplyScalar(texel * 0.3), texel, target);
    expect(target.distanceTo(origin)).toBeLessThan(1e-8);
    snappedShadowTarget(right.clone().multiplyScalar(texel * 0.7), texel, target);
    expect(target.dot(right)).toBeCloseTo(texel);
  });

  it('keeps sun direction fixed after moving and resetting the player', () => {
    const scene = new THREE.Scene();
    const lighting = new PaperLighting(scene);
    lighting.sun.castShadow = true;
    for (const position of [new THREE.Vector3(500, 18, 260), new THREE.Vector3(-40, 2, -70)]) {
      lighting.follow(position);
      expect(lighting.sun.target.position.distanceTo(position)).toBeLessThan(1);
      expect(lighting.sun.position.clone().sub(lighting.sun.target.position).distanceTo(new THREE.Vector3(60, 90, 40))).toBeLessThan(1e-8);
    }
    expect(scene.children).toContain(lighting.sun.target);
    lighting.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it('keeps diffuse fill and reduces direct light under rain and at night', () => {
    const day = paperLightPreset('clear', 'day');
    const rain = paperLightPreset('rain', 'day');
    const night = paperLightPreset('clear', 'night');
    expect(day.key).toBeGreaterThan(rain.key);
    expect(rain.key).toBeGreaterThan(night.key);
    expect(night.fill).toBeGreaterThan(0);
    expect(SHADOW_PRESETS.low.mapSize).toBe(0);
    expect(SHADOW_PRESETS.high.mapSize).toBeGreaterThan(SHADOW_PRESETS.medium.mapSize);
  });

  it('switches shadow quality and disposes stale render targets', () => {
    const lighting = new PaperLighting(new THREE.Scene());
    const renderer = { shadowMap: { enabled: true }, capabilities: { maxTextureSize: 4096 } } as unknown as THREE.WebGLRenderer;
    lighting.setQuality(renderer, 'medium');
    expect(lighting.sun.shadow.mapSize.x).toBe(1024);
    expect(lighting.sun.shadow.camera.right).toBe(48);
    const map = new THREE.WebGLRenderTarget(1024, 1024);
    let disposed = false;
    map.addEventListener('dispose', () => { disposed = true; });
    lighting.sun.shadow.map = map;
    lighting.setQuality(renderer, 'high');
    expect(disposed).toBe(true);
    expect(lighting.sun.shadow.map).toBeNull();
    expect(lighting.sun.shadow.mapSize.x).toBe(2048);
    lighting.setQuality(renderer, 'low');
    expect(renderer.shadowMap.enabled).toBe(false);
    expect(lighting.sun.castShadow).toBe(false);
    lighting.setQuality(renderer, 'medium');
    expect(renderer.shadowMap.enabled).toBe(true);
    expect(lighting.sun.castShadow).toBe(true);
    lighting.dispose();
  });
});

describe('procedural contact shadow', () => {
  it('has an opaque center and transparent edge', () => {
    expect(contactAlpha(0.5, 0.5)).toBe(1);
    expect(contactAlpha(0.5, 0)).toBe(0);
    expect(contactAlpha(0.5, 0.2)).toBeGreaterThan(0);
    expect(contactAlpha(0.5, 0.2)).toBeLessThan(1);
  });

  it('conforms to all tracks, fades above the surface, hides in cockpit and handles reset', () => {
    const car = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1, 4), new THREE.MeshBasicMaterial());
    for (const def of [...RACE_TRACKS, TUTORIAL_TRACK]) {
      const track = buildTrack(def.kind === 'race' ? resolveRaceTrack(def, 42) : def);
      const shadow = new ContactShadow(car);
      for (const i of [100, 500, 0]) {
        const sample = track.samples[i]!;
        const yaw = Math.atan2(-sample.tangent.x, -sample.tangent.z);
        shadow.update(track, sample.position, yaw, 0.4, true, i);
        expect(shadow.mesh.visible).toBe(true);
        expect(shadow.mesh.material.opacity).toBeCloseTo(0.4);
        const vertices = shadow.mesh.geometry.getAttribute('position');
        const point = new THREE.Vector3();
        for (let v = 0; v < vertices.count; v++) {
          point.fromBufferAttribute(vertices, v).add(shadow.mesh.position);
          const surface = trackSurface(track.project(point, i), def.width / 2, 0, 0);
          expect(point.y).toBeCloseTo(surface.height + 0.045, 3);
        }
      }
      const start = track.samples[0]!.position.clone();
      shadow.update(track, start.clone().add(new THREE.Vector3(0, 1, 0)), 0, 0.4, true, 0);
      expect(shadow.mesh.material.opacity).toBeLessThan(0.4);
      shadow.update(track, start.clone().add(new THREE.Vector3(0, 4, 0)), 0, 0.4, true, 0);
      expect(shadow.mesh.visible).toBe(false);
      shadow.update(track, start, 0, 0.4, false, 0);
      expect(shadow.mesh.visible).toBe(false);
      shadow.mesh.geometry.dispose();
      shadow.mesh.material.map?.dispose();
      shadow.mesh.material.dispose();
    }
    car.geometry.dispose();
    car.material.dispose();
  });
});
