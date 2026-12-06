import * as THREE from 'three';
import { CAMPUS_JUNCTIONS, CAMPUS_TRACK_ID } from './CampusRoutes';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BuiltTrack } from './TrackBuilder';
import { SHORTCUT_SPECS } from './ShortcutRoutes';
import { inFoldZone } from './TrackData';
import { resolveCircleCollisions, type BodyState, type Circle } from './colliders';

export type ObstacleType = 'cone' | 'crate' | 'crane' | 'tireStack';

export type Obstacle = Circle & {
  type: ObstacleType;
  yaw: number;
  alongS: number;
  lateral: number;
  y: number;
};

export const OBSTACLE_TYPES: readonly ObstacleType[] = ['cone', 'crate', 'crane', 'tireStack'];
export const OBSTACLE_RADIUS: Record<ObstacleType, number> = {
  cone: 0.35,
  crate: 0.6,
  crane: 0.7,
  tireStack: 0.55,
};

export const MIN_GAP = 3.5;
export const SLOT_STEP = 6;
export const START_MARGIN = 25;
export const CHECKPOINT_MARGIN = 8;
export const SAME_SLOT_MIN_SEPARATION = 4;
const CHECKPOINTS = 8;
const EDGE_MARGIN = 2;
const SECOND_OBSTACLE_CHANCE = 0.3;
const PLACEMENT_ATTEMPTS = 6;

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Widest continuous free span of a cross-section [-halfWidth, halfWidth] between obstacle extents. */
export function largestGap(
  halfWidth: number,
  blockers: ReadonlyArray<{ lateral: number; radius: number }>,
): number {
  const spans = blockers
    .map((item) => [item.lateral - item.radius, item.lateral + item.radius] as const)
    .sort((a, b) => a[0] - b[0]);
  let cursor = -halfWidth;
  let widest = 0;
  for (const [start, end] of spans) {
    widest = Math.max(widest, start - cursor);
    cursor = Math.max(cursor, end);
  }
  return Math.max(widest, halfWidth - cursor);
}

export function generateObstacles(track: BuiltTrack, seed: number): Obstacle[] {
  const { def, samples, length } = track;
  if (def.kind !== 'race' || def.obstacleDensity <= 0) return [];

  const random = mulberry32(seed);
  const halfWidth = def.width / 2;
  const lateralRange = halfWidth - EDGE_MARGIN;
  const chance = Math.min(0.9, def.obstacleDensity * SLOT_STEP);
  const obstacles: Obstacle[] = [];

  for (let s = START_MARGIN; s <= length - START_MARGIN; s += SLOT_STEP) {
    const nearCheckpoint = Array.from({ length: CHECKPOINTS }, (_, k) => (k * length) / CHECKPOINTS)
      .some((distance) => Math.abs(s - distance) < CHECKPOINT_MARGIN);
    const roll = random();
    const wantsSecond = random() < SECOND_OBSTACLE_CHANCE;
    if (nearCheckpoint || roll >= chance) continue;

    let index = 1;
    while (index < samples.length - 1 && samples[index]!.distance < s) index += 1;
    const before = samples[index - 1]!;
    const after = samples[index]!;
    if (def.id === CAMPUS_TRACK_ID && CAMPUS_JUNCTIONS.some(([x,z]) => Math.hypot(after.position.x-x,after.position.z-z)<30)) continue;
    const fraction = (s - before.distance) / (after.distance - before.distance);
    const t=(index-1+fraction)/(samples.length-1);
    if (inFoldZone(def,t,.012)) continue;
    if(def.id==='fold-workshop'&&SHORTCUT_SPECS.some(b=>Math.abs(t-b.start)<.045||Math.abs(t-b.end)<.025||Math.abs(t-(b.start-.065))<.008)||def.id==='fold-workshop'&&Math.abs(t-.38)<.012)continue;
    const position = before.position.clone().lerp(after.position, fraction);
    const right = before.right.clone().lerp(after.right, fraction).normalize();
    const placed: Array<{ lateral: number; radius: number; type: ObstacleType }> = [];
    for (let slot = 0; slot < (wantsSecond ? 2 : 1); slot += 1) {
      for (let attempt = 0; attempt < PLACEMENT_ATTEMPTS; attempt += 1) {
        const lateral = (random() * 2 - 1) * lateralRange;
        const type = OBSTACLE_TYPES[Math.floor(random() * OBSTACLE_TYPES.length)]!;
        const candidate = { lateral, radius: OBSTACLE_RADIUS[type], type };
        if (placed.some((item) => Math.abs(item.lateral - lateral) < SAME_SLOT_MIN_SEPARATION)) continue;
        if (largestGap(halfWidth, [...placed, candidate]) < MIN_GAP) continue;
        placed.push(candidate);
        break;
      }
    }

    for (const item of placed) {
      obstacles.push({
        type: item.type,
        x: position.x + right.x * item.lateral,
        z: position.z + right.z * item.lateral,
        y: position.y,
        radius: item.radius,
        yaw: random() * Math.PI * 2,
        alongS: s,
        lateral: item.lateral,
      });
    }
  }
  return obstacles;
}

function flat(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const result = geometry.index ? geometry.toNonIndexed() : geometry;
  result.deleteAttribute('uv');
  return result;
}

function obstacleGeometry(type: ObstacleType): THREE.BufferGeometry {
  switch (type) {
    case 'cone': {
      const geometry = new THREE.ConeGeometry(0.35, 1, 4);
      geometry.translate(0, 0.5, 0);
      return flat(geometry);
    }
    case 'crate': {
      const geometry = new THREE.BoxGeometry(1.1, 1.1, 1.1);
      geometry.translate(0, 0.55, 0);
      return flat(geometry);
    }
    case 'crane': {
      const body = new THREE.ConeGeometry(0.34, 1.3, 4);
      body.rotateZ(Math.PI / 2);
      body.translate(0, 0.62, 0);
      const wings = new THREE.TetrahedronGeometry(0.7);
      wings.scale(1.5, 0.12, 0.8);
      wings.translate(0, 0.78, 0);
      const neck = new THREE.ConeGeometry(0.14, 0.7, 3);
      neck.rotateZ(-0.6);
      neck.translate(-0.55, 1.05, 0);
      return mergeGeometries([flat(body), flat(wings), flat(neck)])!;
    }
    case 'tireStack': {
      const rings = [0, 1, 2].map((level) => {
        const ring = new THREE.CylinderGeometry(0.55, 0.55, 0.3, 8);
        ring.translate(0, 0.15 + level * 0.3, 0);
        return flat(ring);
      });
      return mergeGeometries(rings)!;
    }
  }
}

export const OBSTACLE_COLORS: Record<ObstacleType, number> = {
  cone: 0xe2725b,
  crate: 0xb99b74,
  crane: 0xf4efe4,
  tireStack: 0x3a3835,
};

export type ObstacleImpact = {
  obstacle: Obstacle;
  impactSpeed: number;
  contactX: number;
  contactZ: number;
  destroyed: boolean;
};

const BREAKABLE: Partial<Record<ObstacleType, { threshold: number; loss: number }>> = {
  cone: { threshold: 1, loss: 0.15 },
  crate: { threshold: 5, loss: 0.35 },
  crane: { threshold: 1, loss: 0.08 },
};
const OBSTACLE_HEIGHT: Record<ObstacleType, number> = {
  cone: 1, crate: 1.1, crane: 1.4, tireStack: 0.9,
};

export class ObstacleField {
  readonly root = new THREE.Group();
  readonly active: Obstacle[];
  private readonly instances = new Map<Obstacle, { mesh: THREE.InstancedMesh; index: number }>();

  private readonly reactions = new Map<Obstacle, { age: number; destroyed: boolean; dx: number; dz: number; strength: number }>();
  private readonly pose = new THREE.Object3D();

  constructor(obstacles: readonly Obstacle[]) {
    this.active = [...obstacles];
    this.createMeshes();
  }

  collide(body: BodyState, height?: number): { body: BodyState; impacts: ObstacleImpact[] } {
    let current = body;
    const impacts: ObstacleImpact[] = [];
    for (const obstacle of this.active) {
      if (height !== undefined && (height >= obstacle.y + OBSTACLE_HEIGHT[obstacle.type] ||
          height + 1.4 <= obstacle.y)) continue;
      if (Math.abs(obstacle.x - current.x) > 4 || Math.abs(obstacle.z - current.z) > 4) continue;
      const collision = resolveCircleCollisions(current, [obstacle]);
      if (!collision.hit) continue;
      const rule = BREAKABLE[obstacle.type];
      const destroyed = rule !== undefined && collision.impactSpeed >= rule.threshold;
      impacts.push({ obstacle, impactSpeed: collision.impactSpeed,
        contactX: collision.contactX, contactZ: collision.contactZ, destroyed });
      if (destroyed) {
        const nx = (collision.contactX - obstacle.x) / obstacle.radius;
        const nz = (collision.contactZ - obstacle.z) / obstacle.radius;
        const impulse = collision.impactSpeed * rule.loss;
        const fx = -Math.sin(current.yaw);
        const fz = -Math.cos(current.yaw);
        const rx = Math.cos(current.yaw);
        const rz = -Math.sin(current.yaw);
        current = {
          ...current,
          speed: current.speed + impulse * (nx * fx + nz * fz),
          lateralSpeed: (current.lateralSpeed ?? 0) + impulse * (nx * rx + nz * rz),
        };
        this.reactions.set(obstacle,{age:0,destroyed:true,dx:-nx,dz:-nz,strength:Math.min(8,collision.impactSpeed*.35)});
        this.hide(obstacle,false);
      } else {
        if(collision.impactSpeed>1 && !this.reactions.has(obstacle)) this.reactions.set(obstacle,{age:0,destroyed:false,dx:0,dz:0,strength:Math.min(1,collision.impactSpeed/12)});
        current = { ...current, x: collision.x, z: collision.z,
          speed: collision.speed, lateralSpeed: collision.lateralSpeed };
      }
    }
    if (impacts.some((impact) => impact.destroyed)) {
      const destroyed = new Set(impacts.filter((impact) => impact.destroyed).map((impact) => impact.obstacle));
      for (let i = this.active.length - 1; i >= 0; i -= 1) {
        if (destroyed.has(this.active[i]!)) this.active.splice(i, 1);
      }
    }
    return { body: current, impacts };
  }

  /** Physical removal is immediate; the original instance becomes non-solid animated debris. */
  update(dt: number, reduced = false): void {
    if(dt<=0)return;
    for(const [obstacle,r] of this.reactions) {
      const instance=this.instances.get(obstacle);
      if(!instance){this.reactions.delete(obstacle);continue;}
      r.age+=dt;
      const duration=r.destroyed?(obstacle.type==='crane'?1.4:.65):.7;
      const t=reduced?1:Math.min(1,r.age/duration);
      const pose=this.pose;
      pose.position.set(obstacle.x,obstacle.y+.03,obstacle.z);
      pose.rotation.set(0,obstacle.yaw,0);
      pose.scale.set(1,1,1);
      if(!r.destroyed) {
        pose.rotation.z=Math.sin(t*Math.PI*4)*(.2*r.strength)*(1-t);
        pose.scale.y=1-.14*Math.sin(Math.PI*t)*r.strength;
      } else if(obstacle.type==='crate') {
        pose.scale.set(1+.22*t,1-.94*t,1+.22*t);
        pose.rotation.y+=.25*t;
      } else if(obstacle.type==='crane') {
        pose.position.x+=r.dx*r.strength*t;
        pose.position.z+=r.dz*r.strength*t;
        pose.position.y+=4*t+Math.sin(Math.PI*t)*1.4;
        pose.rotation.set(-t*1.2,obstacle.yaw+t*2,t*.8);
        pose.scale.setScalar(1-.85*t);
      } else {
        pose.position.x+=r.dx*r.strength*t*.55;
        pose.position.z+=r.dz*r.strength*t*.55;
        pose.position.y+=Math.sin(Math.PI*t)*.7;
        pose.rotation.z=t*Math.PI*1.5;
        pose.scale.setScalar(1-.75*t);
      }
      pose.updateMatrix();
      instance.mesh.setMatrixAt(instance.index,pose.matrix);
      instance.mesh.instanceMatrix.needsUpdate=true;
      if(t>=1){
        if(r.destroyed && obstacle.type!=='crate') this.hide(obstacle);
        else if(r.destroyed) this.instances.delete(obstacle);
        this.reactions.delete(obstacle);
      }
    }
  }

  private hide(obstacle: Obstacle, forget=true): void {
    const instance = this.instances.get(obstacle);
    if (!instance) throw new Error('Missing obstacle mesh instance');
    instance.mesh.setMatrixAt(instance.index, new THREE.Matrix4().makeScale(0, 0, 0));
    instance.mesh.instanceMatrix.needsUpdate = true;
    if(forget)this.instances.delete(obstacle);
  }

  private createMeshes(): void {
    const transform = new THREE.Object3D();
    for (const type of OBSTACLE_TYPES) {
      const items = this.active.filter((obstacle) => obstacle.type === type);
      if (items.length === 0) continue;
      const mesh = new THREE.InstancedMesh(
        obstacleGeometry(type),
        new THREE.MeshStandardMaterial({
          color: OBSTACLE_COLORS[type],
          flatShading: true,
          roughness: 0.95,
          side: type === 'crane' ? THREE.DoubleSide : THREE.FrontSide,
        }),
        items.length,
      );
      items.forEach((item, index) => {
        transform.position.set(item.x, item.y + 0.03, item.z);
        transform.rotation.set(0, item.yaw, 0);
        transform.updateMatrix();
        mesh.setMatrixAt(index, transform.matrix);
        this.instances.set(item, { mesh, index });
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.root.add(mesh);
    }
  }
}
