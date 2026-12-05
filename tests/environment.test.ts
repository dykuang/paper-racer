import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createRaceEnvironment } from '../src/world/RaceEnvironment';
import { buildTrack } from '../src/world/TrackBuilder';
import { KRAFT_CANYON, PAPER_LOOP } from '../src/world/TrackData';
import { createCarModel } from '../src/vehicle/CarModel';
import { PAPER_DART } from '../src/vehicle/carData';
import { createAtmosphere, generatePuddles } from '../src/world/Atmosphere';

describe('race environment', () => {
  it('moves rain with the car and toggles headlights independently of the visible model', () => {
    const environment = createRaceEnvironment(buildTrack(PAPER_LOOP), 'rain', 'night');
    const car = createCarModel(PAPER_DART);
    car.root.position.set(12, 4, -30);
    car.root.visible = false;
    environment.update(car, 0.1, true);
    const rig = environment.root.children.find((child) => child.children.some((item) => item instanceof THREE.SpotLight));
    const rain = environment.root.getObjectByName('paper-rain');
    expect(rig?.visible).toBe(true);
    expect(rig?.position.toArray()).toEqual([12, 4, -30]);
    expect(car.headlightMaterial.emissiveIntensity).toBeGreaterThan(0);
    expect(rain?.position.toArray()).toEqual([12, 4, -30]);
    environment.update(car, 0, false);
    expect(rig?.visible).toBe(false);
    expect(car.headlightMaterial.emissiveIntensity).toBe(0);
  });

  describe('atmospheric effects', () => {
    const countVisible = (root: THREE.Group, name: string) => {
      const points = root.getObjectByName(name) as THREE.Points;
      const opacity = points.geometry.getAttribute('opacity') as THREE.BufferAttribute;
      return Array.from(opacity.array).filter((value) => value > 0).length;
    };

    it('creates rain puddles and emits spray only from moving, grounded wheels on them', () => {
      const track = buildTrack(PAPER_LOOP);
      const rain = createAtmosphere(track, 'rain', 'day');
      const clear = createAtmosphere(track, 'clear', 'day');
      expect(rain.root.getObjectByName('puddles')).toBeDefined();
      expect(clear.root.getObjectByName('puddles')).toBeUndefined();
      const puddle = generatePuddles(track)[0]!;
      const sample = track.samples.find((item) => item.distance >= puddle.distance)!;
      const car = createCarModel(PAPER_DART);
      car.root.position.copy(sample.position).addScaledVector(sample.right, puddle.lateral);
      car.root.rotation.y = Math.atan2(-sample.tangent.x, -sample.tangent.z);
      rain.update(car, 0.1, { speed: 20, grounded: false });
      rain.update(car, 0.1, { speed: 0, grounded: true });
      rain.update(car, 0, { speed: 20, grounded: true });
      expect(countVisible(rain.root, 'water-spray')).toBe(0);
      rain.update(car, 0.1, { speed: 20, grounded: true });
      expect(countVisible(rain.root, 'water-spray')).toBeGreaterThan(0);
      clear.update(car, 0.1, { speed: 20, grounded: true });
      expect(countVisible(clear.root, 'water-spray')).toBe(0);
      rain.update(car, 1, undefined);
      expect(countVisible(rain.root, 'water-spray')).toBe(0);
      const dryRoad = track.samples[300]!;
      car.root.position.copy(dryRoad.position);
      car.root.rotation.y = Math.atan2(-dryRoad.tangent.x, -dryRoad.tangent.z);
      rain.update(car, 0.1, { speed: 20, grounded: true });
      expect(countVisible(rain.root, 'water-spray')).toBe(0);
    });

    it('creates dust off-road in dry weather, but not on wet ground or in the air', () => {
      const track = buildTrack(PAPER_LOOP);
      const dry = createAtmosphere(track, 'clear', 'day');
      const rain = createAtmosphere(track, 'rain', 'day');
      const sample = track.samples[150]!;
      const car = createCarModel(PAPER_DART);
      car.root.position.copy(sample.position).addScaledVector(sample.right, track.def.width / 2 + 5);
      car.root.rotation.y = Math.atan2(-sample.tangent.x, -sample.tangent.z);
      dry.update(car, 0.1, { speed: 20, grounded: false });
      rain.update(car, 0.1, { speed: 20, grounded: true });
      expect(countVisible(dry.root, 'dust')).toBe(0);
      expect(countVisible(rain.root, 'dust')).toBe(0);
      dry.update(car, 0.1, { speed: 20, grounded: true });
      expect(countVisible(dry.root, 'dust')).toBeGreaterThan(0);
      dry.update(car, 2, undefined);
      expect(countVisible(dry.root, 'dust')).toBe(0);
    });

    it('moves windblown leaves and adds depth-layered fog only in foggy weather', () => {
      const track = buildTrack(PAPER_LOOP);
      const fog = createAtmosphere(track, 'fog', 'night');
      const clear = createAtmosphere(track, 'clear', 'night');
      const car = createCarModel(PAPER_DART);
      expect(fog.root.getObjectByName('layered-fog')).toBeDefined();
      expect(clear.root.getObjectByName('layered-fog')).toBeUndefined();
      const leaves = fog.root.getObjectByName('windblown-leaves') as THREE.InstancedMesh;
      fog.update(car, 0);
      const initial = new THREE.Matrix4();
      leaves.getMatrixAt(0, initial);
      fog.update(car, 1);
      const moved = new THREE.Matrix4();
      leaves.getMatrixAt(0, moved);
      expect(moved.equals(initial)).toBe(false);
      fog.update(car, 0);
      const paused = new THREE.Matrix4();
      leaves.getMatrixAt(0, paused);
      expect(paused.equals(moved)).toBe(true);
    });
  });

  it('scales paper rain and optional fog particles by quality', () => {
    const track = buildTrack(PAPER_LOOP);
    const env = createRaceEnvironment(track, 'rain', 'dawn');
    const rain = env.root.getObjectByName('paper-rain') as THREE.Mesh;
    env.setQuality('low');
    expect(rain.geometry.drawRange.count).toBe(600);
    env.setQuality('high');
    expect(rain.geometry.drawRange.count).toBe(2100);
    const fog = createAtmosphere(track, 'fog', 'dusk');
    fog.setQuality('low');
    expect(fog.root.getObjectByName('layered-fog')?.visible).toBe(false);
    fog.setQuality('high');
    expect(fog.root.getObjectByName('layered-fog')?.visible).toBe(true);
  });

  it('uses a bounded number of nearby lights for canyon lamps at night', () => {
    const night = createRaceEnvironment(buildTrack(KRAFT_CANYON), 'clear', 'night');
    const day = createRaceEnvironment(buildTrack(KRAFT_CANYON), 'clear', 'day');
    expect(night.root.children.filter((child) => child instanceof THREE.PointLight)).toHaveLength(3);
    expect(day.root.children.filter((child) => child instanceof THREE.PointLight)).toHaveLength(0);
    const car = createCarModel(PAPER_DART);
    car.root.position.copy(buildTrack(KRAFT_CANYON).samples[0]!.position);
    night.update(car, 0, false);
    const lights = night.root.children.filter((child) => child instanceof THREE.PointLight);
    expect(lights.some((light) => light.position.distanceTo(car.root.position) < 20)).toBe(true);
  });
});
