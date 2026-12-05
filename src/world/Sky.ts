import * as THREE from 'three';
import type { TimeOfDay, Weather } from '../game/Settings';
import type { TrackTheme } from './TrackData';

export type SkyPreset = {
  zenith: THREE.Color; horizon: THREE.Color; fog: THREE.Color;
  near: number; far: number; exposure: number;
};
export function skyPreset(theme: TrackTheme, weather: Weather, time: TimeOfDay): SkyPreset {
  const palettes = {
    dawn: [0x9cb9ce, 0xf4c6a4, 0xe9c9b6, 100, 420, 1.02],
    day: [theme.sky[1], theme.sky[0], theme.sky[1], 150, 560, 1.05],
    dusk: [0x697c9e, 0xf4b18e, 0xc6a7a2, 100, 420, 1.02],
    night: [0x17263e, 0x526780, 0x344b62, 65, 240, 1.08],
  } as const;
  const [top, bottom, mist, near, far, exposure] = palettes[time];
  const zenith = new THREE.Color(top), horizon = new THREE.Color(bottom), fog = new THREE.Color(mist);
  if (weather !== 'clear') {
    const gray = new THREE.Color(time === 'night' ? 0x43576c : 0xaebfc2);
    const mix = weather === 'fog' ? 0.78 : 0.58;
    zenith.lerp(gray, mix); horizon.lerp(gray, mix); fog.lerp(gray, mix);
  }
  return { zenith, horizon, fog, near: weather === 'fog' ? 24 : weather === 'rain' ? Math.min(near, 80) : near,
    far: weather === 'fog' ? 145 : weather === 'rain' ? Math.min(far, 300) : far, exposure };
}
export class PaperSky {
  readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private target?: SkyPreset;
  private current?: SkyPreset;
  constructor(private readonly scene: THREE.Scene) {
    const material = new THREE.ShaderMaterial({
      uniforms: { zenith: { value: new THREE.Color(0xd8e5e3) }, horizon: { value: new THREE.Color(0xf4efe4) } },
      vertexShader: `
        varying vec3 vDirection;
        void main() {
          vDirection = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 zenith;
        uniform vec3 horizon;
        varying vec3 vDirection;
        void main() {
          float t = smoothstep(-0.03, 0.75, normalize(vDirection).y);
          gl_FragColor = vec4(mix(horizon, zenith, t), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 12), material);
    this.mesh.name = 'paper-gradient-sky';
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -100; this.mesh.visible = false;
    scene.add(this.mesh);
  }
  setPreset(preset: SkyPreset): void {
    this.target = preset;
    if (!this.current) this.current = { ...preset, zenith: preset.zenith.clone(), horizon: preset.horizon.clone(), fog: preset.fog.clone() };
    if (!(this.scene.fog instanceof THREE.Fog)) this.scene.fog = new THREE.Fog(preset.fog, preset.near, preset.far);
    this.mesh.visible = true;
  }
  update(dt: number, camera: THREE.Camera, renderer: THREE.WebGLRenderer): void {
    const a = this.current, b = this.target;
    if (!a || !b || !this.mesh.visible) return;
    const t = 1 - Math.exp(-5 * Math.max(0, dt));
    a.zenith.lerp(b.zenith,t); a.horizon.lerp(b.horizon,t); a.fog.lerp(b.fog,t);
    a.near = THREE.MathUtils.lerp(a.near,b.near,t); a.far = THREE.MathUtils.lerp(a.far,b.far,t);
    a.exposure = THREE.MathUtils.lerp(a.exposure,b.exposure,t);
    this.mesh.position.copy(camera.position);
    this.mesh.material.uniforms.zenith!.value.copy(a.zenith);
    this.mesh.material.uniforms.horizon!.value.copy(a.horizon);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(a.fog); this.scene.fog.near = a.near; this.scene.fog.far = a.far;
    }
    renderer.toneMappingExposure = a.exposure;
  }
  hide(): void { this.mesh.visible = false; }
  dispose(): void {
    this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose();
  }
}
