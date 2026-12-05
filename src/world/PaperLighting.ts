import * as THREE from 'three';
import type { TimeOfDay, Weather } from '../game/Settings';

export const SHADOW_QUALITIES = ['low', 'medium', 'high'] as const;
export type ShadowQuality = (typeof SHADOW_QUALITIES)[number];
export const DEFAULT_SHADOW_QUALITY: ShadowQuality = 'medium';

export function normalizeShadowQuality(value: unknown): ShadowQuality {
  return SHADOW_QUALITIES.includes(value as ShadowQuality)
    ? value as ShadowQuality : DEFAULT_SHADOW_QUALITY;
}

// Low keeps the cheap contact shadow but skips the entire directional shadow pass.
export const SHADOW_PRESETS = {
  low: { mapSize: 0, halfExtent: 0 },
  medium: { mapSize: 1024, halfExtent: 48 },
  high: { mapSize: 2048, halfExtent: 64 },
} as const;

const SUN_OFFSET = new THREE.Vector3(60, 90, 40);
const LIGHT_BACK = SUN_OFFSET.clone().normalize();
const LIGHT_RIGHT = new THREE.Vector3(0, 1, 0).cross(LIGHT_BACK).normalize();
const LIGHT_UP = LIGHT_BACK.clone().cross(LIGHT_RIGHT).normalize();

/** Quantize in light-space, not world X/Z: the shadow texels stay on the world as the car moves. */
export function snappedShadowTarget(position: THREE.Vector3, texelSize: number, out: THREE.Vector3): THREE.Vector3 {
  const x = position.dot(LIGHT_RIGHT);
  const y = position.dot(LIGHT_UP);
  const z = position.dot(LIGHT_BACK);
  return out.copy(LIGHT_RIGHT).multiplyScalar(Math.round(x / texelSize) * texelSize)
    .addScaledVector(LIGHT_UP, Math.round(y / texelSize) * texelSize)
    .addScaledVector(LIGHT_BACK, z);
}

export function paperLightPreset(weather: Weather, time: TimeOfDay) {
  if (time === 'dawn' || time === 'dusk') {
    const dawn = time === 'dawn';
    const cloud = weather !== 'clear';
    return { sky: dawn ? 0xcbdced : 0xa9b5d2, ground: dawn ? 0xd6c8b0 : 0xb5a8a2,
      fill: cloud ? 1.05 : 1.0, sun: dawn ? 0xffd8a5 : 0xffb381, key: cloud ? 0.75 : 1.5, contact: 0.37 };
  }
  if (time === 'night') return {
    sky: 0xc5d8f1, ground: 0x78879b, fill: 0.82, sun: 0xb7d0f3, key: 0.55, contact: 0.31,
  };
  if (weather !== 'clear') return {
    sky: 0xe5edf0, ground: 0xc1cbb9, fill: 1.05, sun: 0xf4f0e8, key: 1.05, contact: 0.33,
  };
  return { sky: 0xfff8e9, ground: 0xc8d1b8, fill: 1.12, sun: 0xffe8ca, key: 1.8, contact: 0.42 };
}

export class PaperLighting {
  readonly hemisphere = new THREE.HemisphereLight();
  readonly sun = new THREE.DirectionalLight();
  contactOpacity = 0.42;
  private texelSize = 1;
  private readonly anchor = new THREE.Vector3();
  private target?: ReturnType<typeof paperLightPreset>;
  private readonly skyColor = new THREE.Color();
  private readonly groundColor = new THREE.Color();
  private readonly sunColor = new THREE.Color();

  constructor(scene: THREE.Scene) {
    this.sun.position.copy(SUN_OFFSET);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 240;
    this.sun.shadow.bias = -0.00015;
    this.sun.shadow.normalBias = 0.025;
    this.sun.shadow.radius = 2;
    scene.add(this.hemisphere, this.sun, this.sun.target);
    this.setEnvironment('clear', 'day');
  }

  setEnvironment(weather: Weather, time: TimeOfDay, immediate = true): void {
    this.target = paperLightPreset(weather, time);
    if (immediate) this.updateEnvironment(0, true);
  }
  updateEnvironment(dt: number, immediate = false): void {
    const p = this.target;
    if (!p) return;
    const t = immediate ? 1 : 1 - Math.exp(-5 * Math.max(0, dt));
    this.hemisphere.color.lerp(this.skyColor.setHex(p.sky), t);
    this.hemisphere.groundColor.lerp(this.groundColor.setHex(p.ground), t);
    this.hemisphere.intensity = THREE.MathUtils.lerp(this.hemisphere.intensity,p.fill,t);
    this.sun.color.lerp(this.sunColor.setHex(p.sun),t);
    this.sun.intensity = THREE.MathUtils.lerp(this.sun.intensity,p.key,t);
    this.contactOpacity = THREE.MathUtils.lerp(this.contactOpacity,p.contact,t);
  }

  setQuality(renderer: THREE.WebGLRenderer, quality: ShadowQuality): void {
    const preset = SHADOW_PRESETS[quality];
    const enabled = preset.mapSize > 0;
    renderer.shadowMap.enabled = enabled;
    this.sun.castShadow = enabled;
    const size = Math.min(preset.mapSize, renderer.capabilities.maxTextureSize);
    // Three.js allocates a shadow target lazily; dispose it on resize or disable.
    if (!enabled || this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    if (!enabled) return;
    this.sun.shadow.mapSize.set(size, size);
    const camera = this.sun.shadow.camera;
    camera.left = camera.bottom = -preset.halfExtent;
    camera.right = camera.top = preset.halfExtent;
    camera.updateProjectionMatrix();
    this.texelSize = 2 * preset.halfExtent / size;
    this.sun.shadow.needsUpdate = true;
  }

  follow(position: THREE.Vector3): void {
    if (!this.sun.castShadow) return;
    snappedShadowTarget(position, this.texelSize, this.anchor);
    this.sun.target.position.copy(this.anchor);
    this.sun.position.copy(this.anchor).add(SUN_OFFSET);
  }

  dispose(): void {
    this.sun.shadow.dispose();
    this.sun.removeFromParent();
    this.sun.target.removeFromParent();
    this.hemisphere.removeFromParent();
  }
}
