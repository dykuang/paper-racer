import * as THREE from 'three';
import type { Weather, TimeOfDay } from '../game/Settings';
import type { CarModel } from '../vehicle/CarModel';
import type { BuiltTrack, TrackSample } from './TrackBuilder';
import type { ShadowQuality } from './PaperLighting';

type Puddle = { distance: number; lateral: number; halfLength: number; halfWidth: number };
export type DrivingEffects = { speed: number; grounded: boolean };

export function generatePuddles(track: BuiltTrack): Puddle[] {
  const puddles: Puddle[] = [];
  for (let distance = 45; distance < track.length - 20; distance += 70) {
    const side = puddles.length % 2 === 0 ? 1 : -1;
    puddles.push({ distance, lateral: side * track.def.width * 0.18, halfLength: 5, halfWidth: 1.8 });
  }
  return puddles;
}

function sampleAt(track: BuiltTrack, distance: number): TrackSample {
  const s = THREE.MathUtils.clamp(distance, 0, track.length);
  let low = 0;
  let high = track.samples.length - 1;
  while (low + 1 < high) {
    const middle = Math.floor((low + high) / 2);
    if (track.samples[middle]!.distance <= s) low = middle;
    else high = middle;
  }
  const a = track.samples[low]!;
  const b = track.samples[high]!;
  const t = (s - a.distance) / (b.distance - a.distance);
  return {
    position: a.position.clone().lerp(b.position, t),
    tangent: a.tangent.clone().lerp(b.tangent, t).normalize(),
    right: a.right.clone().lerp(b.right, t).normalize(),
    distance: s,
  };
}

function puddleMesh(track: BuiltTrack, puddles: readonly Puddle[]): THREE.Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  const steps = 20;
  for (const puddle of puddles) {
    const start = positions.length / 3;
    for (let i = 0; i <= steps; i += 1) {
      const along = i / steps * 2 - 1;
      const sample = sampleAt(track, puddle.distance + along * puddle.halfLength);
      const width = puddle.halfWidth * Math.sqrt(Math.max(0, 1 - along * along));
      for (const side of [-1, 1]) {
        const p = sample.position.clone().addScaledVector(sample.right, puddle.lateral + side * width);
        positions.push(p.x, p.y + 0.045, p.z);
      }
      if (i > 0) {
        const a = start + (i - 1) * 2;
        const b = start + i * 2;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    color: 0x829eaa, roughness: 0.48, metalness: 0.02, transparent: true,
    opacity: 0.52, depthWrite: false, side: THREE.DoubleSide,
  }));
  mesh.name = 'puddles';
  mesh.receiveShadow = true;
  return mesh;
}

function pointMaterial(color: number, size: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, size: { value: size } },
    vertexShader: `
      attribute float opacity;
      varying float vOpacity;
      uniform float size;
      void main() {
        vOpacity = opacity;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(size * 300.0 / max(1.0, -mv.z), 1.0, 120.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 color;
      varying float vOpacity;
      void main() {
        float distanceFromCenter = length(gl_PointCoord - vec2(0.5)) * 2.0;
        float alpha = (1.0 - smoothstep(0.0, 1.0, distanceFromCenter)) * vOpacity;
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(color, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
}

class ParticlePool {
  readonly points: THREE.Points;
  private readonly positions: Float32Array;
  private readonly opacity: Float32Array;
  private readonly velocities: Float32Array;
  private readonly ages: Float32Array;
  private readonly lives: Float32Array;
  private cursor = 0;

  constructor(private readonly capacity: number, color: number, size: number, name: string) {
    this.positions = new Float32Array(capacity * 3);
    this.opacity = new Float32Array(capacity);
    this.velocities = new Float32Array(capacity * 3);
    this.ages = new Float32Array(capacity);
    this.lives = new Float32Array(capacity);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geometry.setAttribute('opacity', new THREE.BufferAttribute(this.opacity, 1));
    this.points = new THREE.Points(geometry, pointMaterial(color, size));
    this.points.name = name;
    this.points.frustumCulled = false;
  }

  emit(position: THREE.Vector3, velocity: THREE.Vector3, life: number): void {
    const i = this.cursor;
    this.cursor = (i + 1) % this.capacity;
    this.positions.set(position.toArray(), i * 3);
    this.velocities.set(velocity.toArray(), i * 3);
    this.ages[i] = 0;
    this.lives[i] = life;
    this.opacity[i] = 0.8;
  }

  update(dt: number, gravity: number, wind: number): void {
    if (dt <= 0) return;
    for (let i = 0; i < this.capacity; i += 1) {
      const life = this.lives[i]!;
      if (life === 0 || this.ages[i]! >= life) continue;
      const age = this.ages[i]! + dt;
      this.ages[i] = age;
      this.opacity[i] = Math.max(0, 1 - age / life) * 0.8;
      this.velocities[i * 3] = this.velocities[i * 3]! + wind * dt;
      this.velocities[i * 3 + 1] = this.velocities[i * 3 + 1]! - gravity * dt;
      for (let axis = 0; axis < 3; axis += 1) {
        this.positions[i * 3 + axis] = this.positions[i * 3 + axis]! +
          this.velocities[i * 3 + axis]! * dt;
      }
    }
    this.points.geometry.getAttribute('position').needsUpdate = true;
    this.points.geometry.getAttribute('opacity').needsUpdate = true;
  }
}

export function createAtmosphere(track: BuiltTrack, weather: Weather, timeOfDay: TimeOfDay): {
  root: THREE.Group;
  setQuality: (quality: ShadowQuality) => void;
  update: (car: CarModel, dt: number, driving?: DrivingEffects) => void;
} {
  const root = new THREE.Group();
  const puddles = weather === 'rain' && track.def.kind === 'race' ? generatePuddles(track) : [];
  if (puddles.length) root.add(puddleMesh(track, puddles));
  const water = new ParticlePool(160, 0xc9edf4, 0.22, 'water-spray');
  const dust = new ParticlePool(120, 0xc8b89a, 0.9, 'dust');
  root.add(water.points, dust.points);

  let seed = 539;
  const random = (): number => {
    seed = seed * 16807 % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const leafCount = 40;
  const leafSeeds = Array.from({ length: leafCount }, () => [random(), random(), random(), random()]);
  const leafGeometry = new THREE.BufferGeometry();
  leafGeometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.11, 0, 0, 0, 0, 0.22, 0.11, 0, 0, 0, 0, -0.22,
  ], 3));
  leafGeometry.setIndex([0, 1, 2, 0, 2, 3]);
  const leaves = new THREE.InstancedMesh(leafGeometry, new THREE.MeshBasicMaterial({
    color: 0xc48e57, side: THREE.DoubleSide, transparent: true, opacity: 0.8, depthWrite: false,
  }), leafCount);
  leaves.name = 'windblown-leaves';
  leaves.frustumCulled = false;
  root.add(leaves);
  const leafTransform = new THREE.Object3D();

  let fog: THREE.Points | undefined;
  const fogSeeds: number[][] = [];
  if (weather === 'fog') {
    const count = 70;
    for (let i = 0; i < count; i += 1) fogSeeds.push([random(), random(), random()]);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute('opacity', new THREE.BufferAttribute(new Float32Array(count).fill(0.18), 1));
    fog = new THREE.Points(geometry, pointMaterial(timeOfDay === 'night' ? 0x8293a5 : 0xdce9e8, 15));
    fog.name = 'layered-fog';
    fog.frustumCulled = false;
    root.add(fog);
  }

  let time = 0;
  let emission = 0;
  let lastIndex: number | undefined;
  const previousCar = new THREE.Vector3();
  let hasPreviousCar = false;
  const wheel = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  return {
    root,
    setQuality: (quality) => {
      leaves.visible = quality !== 'low';
      if (fog) fog.visible = quality === 'high';
      dust.points.visible = quality !== 'low';
    },
    update: (car, dt, driving) => {
      time += dt;
      const wind = 1.6 + Math.sin(time * 0.4) * 0.7;
      for (let i = 0; leaves.visible && i < leafCount; i += 1) {
        const [x, y, z, phase] = leafSeeds[i]!;
        leafTransform.position.set(
          car.root.position.x + ((x! * 45 + time * wind) % 45) - 22.5,
          car.root.position.y + 1 + ((y! * 10 - time * (0.5 + phase!)) % 10 + 10) % 10,
          car.root.position.z + ((z! * 50 + time * 0.8) % 50) - 25,
        );
        leafTransform.rotation.set(time * (1 + phase!), time * 0.5 + phase! * 6, time * 1.3);
        leafTransform.scale.setScalar(0.65 + phase! * 0.7);
        leafTransform.updateMatrix();
        leaves.setMatrixAt(i, leafTransform.matrix);
      }
      leaves.instanceMatrix.needsUpdate = true;
      if (fog?.visible) {
        fog.position.copy(car.root.position);
        const positions = fog.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < fogSeeds.length; i += 1) {
          const [x, y, z] = fogSeeds[i]!;
          positions.setXYZ(i, ((x! * 100 + time * wind * 0.5) % 100) - 50,
            y! * 14 - 1, ((z! * 100 + time * 0.3) % 100) - 50);
        }
        positions.needsUpdate = true;
      }
      water.update(dt, 9.81, wind);
      dust.update(dt, -0.4, wind);
      if (!driving || !driving.grounded || Math.abs(driving.speed) < 3 || dt <= 0) {
        emission = 0;
        return;
      }
      emission += dt;
      if (emission < 0.05) return;
      emission %= 0.05;
      const yaw = car.root.rotation.y;
      if (hasPreviousCar && Math.hypot(car.root.position.x - previousCar.x, car.root.position.z - previousCar.z) > 12) {
        lastIndex = undefined;
      }
      previousCar.copy(car.root.position);
      hasPreviousCar = true;
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      const rx = Math.cos(yaw);
      const rz = -Math.sin(yaw);
      for (const side of [-1, 1]) {
        wheel.set(car.root.position.x - fx + rx * side, 0, car.root.position.z - fz + rz * side);
        const projection = track.project(wheel, lastIndex);
        lastIndex = projection.index;
        const offRoad = Math.abs(projection.lateralOffset) > track.def.width / 2;
        const puddle = puddles.some((item) => {
          let along = Math.abs(projection.alongS - item.distance);
          if (track.def.closed) along = Math.min(along, track.length - along);
          if (along >= item.halfLength) return false;
          const width = item.halfWidth * Math.sqrt(1 - (along / item.halfLength) ** 2);
          return Math.abs(projection.lateralOffset - item.lateral) < width;
        });
        if (!puddle && (!offRoad || weather === 'rain')) continue;
        const surfaceY = offRoad
          ? projection.position.y * (1 - THREE.MathUtils.clamp(
            (Math.abs(projection.lateralOffset) - track.def.width / 2) / 12, 0, 1))
          : projection.position.y;
        wheel.y = surfaceY + 0.12;
        const rearward = Math.sign(driving.speed);
        velocity.set(-fx * rearward * (2 + Math.abs(driving.speed) * 0.12) + rx * side * (0.7 + random()),
          puddle ? 2 + random() * 2 : 0.6 + random(),
          -fz * rearward * (2 + Math.abs(driving.speed) * 0.12) + rz * side * (0.7 + random()));
        (puddle ? water : dust).emit(wheel, velocity, puddle ? 0.6 : 1.4);
      }
    },
  };
}
