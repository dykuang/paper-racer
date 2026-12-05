import * as THREE from 'three';
import type { TimeOfDay, Weather } from '../game/Settings';
import type { BuiltTrack } from './TrackBuilder';
import type { CarModel } from '../vehicle/CarModel';
import { createAtmosphere, type DrivingEffects } from './Atmosphere';
import type { ShadowQuality } from './PaperLighting';

export type RaceEnvironment = {
  root: THREE.Group;
  setQuality: (quality: ShadowQuality) => void;
  update: (car: CarModel, dt: number, headlights: boolean, driving?: DrivingEffects) => void;
};

export function createRaceEnvironment(
  track: BuiltTrack, weather: Weather, timeOfDay: TimeOfDay,
): RaceEnvironment {
  const root = new THREE.Group();
  const atmosphere = createAtmosphere(track, weather, timeOfDay);
  root.add(atmosphere.root);
  const headlightRig = new THREE.Group();
  for (const x of [-0.48, 0.48]) {
    const light = new THREE.SpotLight(0xffedc4, 1600, 65, Math.PI / 7, 0.55, 2);
    light.position.set(x, 0.7, -1.65);
    light.target.position.set(x * 1.6, -0.5, -24);
    headlightRig.add(light, light.target);
  }
  root.add(headlightRig);

  const lamps: THREE.Vector3[] = [];
  const nearbyLights: THREE.PointLight[] = [];
  if (track.def.id === 'kraft-canyon') {
    const poleGeometry = new THREE.CylinderGeometry(0.12, 0.16, 5, 6);
    const bulbGeometry = new THREE.BoxGeometry(0.75, 0.35, 0.75);
    const poleMaterial = new THREE.MeshStandardMaterial({ color: 0x64594e, roughness: 1 });
    const bulbMaterial = new THREE.MeshStandardMaterial({
      color: 0xffe6a3, emissive: 0xffcc66, emissiveIntensity: timeOfDay === 'night' ? 2 : 0.1,
    });
    for (let i = 0; i < 32; i += 1) {
      const sample = track.samples[Math.floor(i * (track.samples.length - 1) / 32)]!;
      const pos = sample.position.clone().addScaledVector(sample.right, (track.def.width / 2 + 2.2) * (i % 2 ? -1 : 1));
      const pole = new THREE.Mesh(poleGeometry, poleMaterial);
      pole.position.copy(pos).add(new THREE.Vector3(0, 2.5, 0));
      const bulb = new THREE.Mesh(bulbGeometry, bulbMaterial);
      bulb.position.copy(pos).add(new THREE.Vector3(0, 5.1, 0));
      root.add(pole, bulb);
      lamps.push(bulb.position.clone());
    }
    if (timeOfDay === 'night') {
      for (let i = 0; i < 3; i += 1) {
        const lamp = new THREE.PointLight(0xffcd78, 260, 38, 2);
        root.add(lamp);
        nearbyLights.push(lamp);
      }
    }
  }

  let rain: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | undefined;
  let rainCount = 350;
  let rainTime = 0;
  let rainWind = 0;
  const baseRain: number[] = [];
  if (weather === 'rain') {
    let seed = 719;
    const random = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 350; i += 1) {
      baseRain.push((random() - 0.5) * 55, random() * 22, (random() - 0.5) * 65);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(350 * 6 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    rain = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      color: 0xd3e6ed, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide,
    }));
    rain.name = 'paper-rain';
    rain.frustumCulled = false;
    root.add(rain);
  }

  return {
    root,
    setQuality: (quality) => {
      rainCount = { low: 100, medium: 220, high: 350 }[quality];
      rain?.geometry.setDrawRange(0, rainCount * 6);
      atmosphere.setQuality(quality);
    },
    update: (car, dt, headlights, driving) => {
      atmosphere.update(car, dt, driving);
      headlightRig.position.copy(car.root.position);
      headlightRig.rotation.copy(car.root.rotation);
      headlightRig.visible = headlights;
      car.headlightMaterial.emissive.setHex(headlights ? 0xffd989 : 0x000000);
      car.headlightMaterial.emissiveIntensity = headlights ? 1.5 : 0;
      if (nearbyLights.length) {
        const closest = [...lamps].sort((a, b) => a.distanceToSquared(car.root.position) - b.distanceToSquared(car.root.position));
        nearbyLights.forEach((light, index) => light.position.copy(closest[index]!));
      }
      if (rain) {
        rain.position.copy(car.root.position);
        rainTime = (rainTime + dt * 18) % 22;
        rainWind = (rainWind + dt * 1.6) % 55;
        const positions = rain.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < rainCount; i += 1) {
          const x = ((baseRain[i * 3]! + rainWind + 27.5) % 55) - 27.5;
          const y = (baseRain[i * 3 + 1]! - rainTime + 22) % 22;
          const z = baseRain[i * 3 + 2]!;
          const k = i * 6, w = 0.035 + (i % 3) * 0.012;
          positions.setXYZ(k, x, y, z);
          positions.setXYZ(k+1, x+w, y, z+w);
          positions.setXYZ(k+2, x+0.18+w, y+1.15, z+0.1+w);
          positions.setXYZ(k+3, x, y, z);
          positions.setXYZ(k+4, x+0.18+w, y+1.15, z+0.1+w);
          positions.setXYZ(k+5, x+0.18, y+1.15, z+0.1);
        }
        positions.needsUpdate = true;
      }
    },
  };
}
