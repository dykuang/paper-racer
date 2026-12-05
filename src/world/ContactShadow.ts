import * as THREE from 'three';
import { trackSurface, type BuiltTrack } from './TrackBuilder';

const TEXTURE_SIZE = 64;
const SEGMENTS = 4;
const MAX_HEIGHT = 3;

/** Analytic soft elliptical alpha, no DOM, downloaded image or external asset. */
export function contactAlpha(u: number, v: number): number {
  const r = Math.hypot(u * 2 - 1, v * 2 - 1);
  const t = THREE.MathUtils.clamp((r - 0.24) / 0.76, 0, 1);
  return 1 - t * t * (3 - 2 * t);
}

function makeTexture(): THREE.DataTexture {
  const data = new Uint8Array(TEXTURE_SIZE * TEXTURE_SIZE * 4);
  for (let y = 0; y < TEXTURE_SIZE; y++) {
    for (let x = 0; x < TEXTURE_SIZE; x++) {
      const i = (y * TEXTURE_SIZE + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(255 * contactAlpha(x / (TEXTURE_SIZE - 1), y / (TEXTURE_SIZE - 1)));
    }
  }
  const texture = new THREE.DataTexture(data, TEXTURE_SIZE, TEXTURE_SIZE);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Independent world-space decal: stays on the road, including while the car jumps. */
export class ContactShadow {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly width: number;
  private readonly length: number;
  private readonly uv: THREE.BufferAttribute;
  private readonly vertices: THREE.BufferAttribute;
  private readonly point = new THREE.Vector3();
  private readonly previous = new THREE.Vector3(Infinity, Infinity, Infinity);
  private previousYaw = Infinity;
  private previousOpacity = -1;
  private index?: number;

  constructor(car: THREE.Object3D) {
    const size = new THREE.Box3().setFromObject(car).getSize(new THREE.Vector3());
    this.width = Math.max(1, size.x) * 1.25;
    this.length = Math.max(2, size.z) * 1.2;
    const geometry = new THREE.PlaneGeometry(1, 1, SEGMENTS, SEGMENTS);
    this.uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
    this.vertices = geometry.getAttribute('position') as THREE.BufferAttribute;
    this.vertices.setUsage(THREE.DynamicDrawUsage);
    const material = new THREE.MeshBasicMaterial({
      color: 0x292b27, map: makeTexture(), transparent: true, depthWrite: false,
      toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      opacity: 0,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  update(track: BuiltTrack, position: THREE.Vector3, yaw: number, opacity: number, visible = true, hint?: number): void {
    if (!visible) {
      this.mesh.visible = false;
      return;
    }
    if (this.mesh.visible && position.equals(this.previous) && yaw === this.previousYaw && opacity === this.previousOpacity) return;
    if (this.previous.distanceToSquared(position) > 400) this.index = undefined;
    this.previous.copy(position);
    this.previousYaw = yaw;
    this.previousOpacity = opacity;
    const projection = track.project(position, hint ?? this.index);
    this.index = projection.index;
    const ground = trackSurface(projection, track.def.width / 2, 0, 0).height;
    const height = Math.max(0, position.y - ground);
    this.mesh.visible = height < MAX_HEIGHT;
    if (!this.mesh.visible) return;
    this.mesh.material.opacity = opacity * (1 - height / MAX_HEIGHT) ** 2;
    const spread = 1 + height * 0.18;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    this.mesh.position.set(position.x, ground, position.z);
    for (let i = 0; i < this.vertices.count; i++) {
      const x = (this.uv.getX(i) - 0.5) * this.width * spread;
      const z = (0.5 - this.uv.getY(i)) * this.length * spread;
      const dx = x * c + z * s;
      const dz = -x * s + z * c;
      this.point.set(position.x + dx, 0, position.z + dz);
      const surface = trackSurface(track.project(this.point, this.index), track.def.width / 2, 0, 0);
      // Road ribbon is 0.025 m above the physics surface.
      this.vertices.setXYZ(i, dx, surface.height - ground + 0.045, dz);
    }
    this.vertices.needsUpdate = true;
  }
}
