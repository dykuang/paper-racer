import * as THREE from 'three';
import { damageAt } from '../vehicle/PaperDamage';
import { CARS, type CarSpec } from '../vehicle/carData';
import { createCarModel, type CarModel } from '../vehicle/CarModel';
import { type ObstacleField, type ObstacleImpact } from '../world/Obstacles';
import type { BuiltTrack, TrackSample } from '../world/TrackBuilder';
import { resolveCarCollision, type MovingCar } from '../world/colliders';
import type { VehicleState } from '../vehicle/Vehicle';
import { stepVertical, type VerticalState } from '../vehicle/VerticalMotion';

export type Rival = {
  model: CarModel;
  spec: CarSpec;
  distance: number;
  speed: number;
  lane: number;
  lateralSpeed: number;
  preferredLane: number;
  targetSpeed: number;
  throttle: number;
  exhaustClock: number;
  finished: boolean;
  vertical: VerticalState;
};

function sampleAt(track: BuiltTrack, distance: number): TrackSample {
  const s = track.def.closed ? ((distance % track.length) + track.length) % track.length : THREE.MathUtils.clamp(distance, 0, track.length);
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

export function createRivals(track: BuiltTrack, group: THREE.Group): Rival[] {
  return [1, 2, 3].map((number) => {
    const spec = CARS[number]!;
    const model = createCarModel(spec);
    group.add(model.root);
    const rival: Rival = {
      model, spec, distance: number * 6, speed: 0, lateralSpeed: 0,
      lane: (number - 2) * track.def.width * 0.2,
      preferredLane: (number - 2) * track.def.width * 0.2,
      targetSpeed: spec.topSpeed / 3.6 * (0.84 + number * 0.035), throttle: 0, exhaustClock: 0, finished: false,
      vertical: { y: sampleAt(track, number * 6).position.y, speed: 0, grounded: true },
    };
    positionRival(track, rival, 0);
    return rival;
  });
}

function positionRival(track: BuiltTrack, rival: Rival, dt: number): void {
  const sample = sampleAt(track, rival.distance);
  if (dt > 0) {
    rival.vertical = stepVertical(rival.vertical, sample.position.y, rival.speed * sample.tangent.y, dt, Math.abs(rival.speed));
  } else if (rival.vertical.grounded || rival.vertical.y < sample.position.y) {
    rival.vertical = { y: sample.position.y, speed: rival.speed * sample.tangent.y, grounded: true };
  }
  rival.model.root.position.copy(sample.position).addScaledVector(sample.right, rival.lane);
  rival.model.root.position.y = rival.vertical.y;
  rival.model.root.rotation.order = 'YXZ';
  rival.model.root.rotation.y = Math.atan2(-sample.tangent.x, -sample.tangent.z);
  rival.model.root.rotation.x = rival.vertical.grounded
    ? Math.asin(sample.tangent.y) : Math.atan2(rival.vertical.speed, Math.max(rival.speed, 1));
  for (const wheel of rival.model.wheels) wheel.rotation.x += rival.speed * dt / 0.34;
}

function rivalBody(rival: Rival): MovingCar {
  const root = rival.model.root;
  return {
    x: root.position.x, z: root.position.z, yaw: root.rotation.y,
    speed: rival.speed, lateralSpeed: rival.lateralSpeed, mass: rival.spec.mass,
  };
}

function applyRivalBody(track: BuiltTrack, rival: Rival, body: MovingCar): void {
  const root = rival.model.root;
  const sample = sampleAt(track, rival.distance);
  const dx = body.x - root.position.x;
  const dz = body.z - root.position.z;
  const horizontalLength = Math.hypot(sample.tangent.x, sample.tangent.z);
  rival.distance = THREE.MathUtils.clamp(
    rival.distance + (dx * sample.tangent.x + dz * sample.tangent.z) / horizontalLength,
    0, track.length * track.def.laps - 1e-6,
  );
  rival.lane += dx * sample.right.x + dz * sample.right.z;
  rival.speed = body.speed;
  rival.lateralSpeed = body.lateralSpeed;
  positionRival(track, rival, 0);
}

export function stepRivals(
  track: BuiltTrack, rivals: Rival[], field: ObstacleField, dt: number, grip = 1,
): ObstacleImpact[] {
  const impacts: ObstacleImpact[] = [];
  for (const rival of rivals) {
    if (rival.finished) continue;
    const s = track.def.closed ? rival.distance % track.length : rival.distance;
    const blocker = field.active.find((obstacle) => {
      const ahead = track.def.closed ? (obstacle.alongS - s + track.length) % track.length : obstacle.alongS - s;
      return ahead >= 0 && ahead < 22 && Math.abs(obstacle.lateral - rival.lane) < 2;
    });
    const laneLimit = track.def.width / 2 - 1.8;
    const targetLane = blocker
      ? THREE.MathUtils.clamp(blocker.lateral + (blocker.lateral >= 0 ? -3 : 3), -laneLimit, laneLimit)
      : rival.preferredLane;
    const targetLateralSpeed = THREE.MathUtils.clamp((targetLane - rival.lane) * 1.5, -4, 4);
    rival.lateralSpeed += (targetLateralSpeed - rival.lateralSpeed) * (1 - Math.exp(-4 * grip * dt));
    rival.lane += rival.lateralSpeed * dt;
    const here = sampleAt(track, rival.distance);
    const lookAhead = THREE.MathUtils.clamp(rival.speed * 0.85, 14, 36);
    const mid = sampleAt(track, rival.distance + lookAhead / 2);
    const ahead = sampleAt(track, rival.distance + lookAhead);
    const angle = (a: TrackSample, b: TrackSample) => Math.acos(THREE.MathUtils.clamp(a.tangent.dot(b.tangent), -1, 1));
    const turn = Math.max(angle(here, mid), angle(mid, ahead));
    const cornerSpeed = Math.sqrt(10.5 * lookAhead / 2 / Math.max(0.01, turn));
    const target = Math.min(rival.targetSpeed, cornerSpeed) * Math.sqrt(grip);
    rival.throttle = rival.vertical.grounded ? THREE.MathUtils.clamp((target - rival.speed) / 5, 0, 1) : 0;
    if (rival.vertical.grounded) {
      const acceleration = rival.spec.engineForce / rival.spec.mass * 0.48 * (1 - 0.45 * Math.max(0, rival.speed) / (rival.spec.topSpeed / 3.6));
      rival.speed += THREE.MathUtils.clamp(target - rival.speed, -10 * grip * dt, Math.max(2.5, acceleration) * grip * dt);
    }
    rival.distance = THREE.MathUtils.clamp(rival.distance + rival.speed * dt, 0, track.length * track.def.laps);
    rival.finished = rival.distance >= track.length * track.def.laps;
    rival.model.root.visible = !rival.finished;
    if (!rival.finished) {
      positionRival(track, rival, dt);
      const root = rival.model.root;
      const collision = field.collide({
        x: root.position.x, z: root.position.z, yaw: root.rotation.y,
        speed: rival.speed, lateralSpeed: rival.lateralSpeed,
      }, rival.vertical.y);
      if (collision.impacts.length) {
        for(const impact of collision.impacts)damageAt(rival.model,impact.impactSpeed,impact.contactX,impact.contactZ);
        const sample = sampleAt(track, rival.distance);
        const dx = collision.body.x - root.position.x;
        const dz = collision.body.z - root.position.z;
        const horizontalLength = Math.hypot(sample.tangent.x, sample.tangent.z);
        rival.distance = THREE.MathUtils.clamp(
          rival.distance + (dx * sample.tangent.x + dz * sample.tangent.z) / horizontalLength,
          0, track.length * track.def.laps - 1e-6,
        );
        rival.lane += dx * sample.right.x + dz * sample.right.z;
        rival.speed = collision.body.speed;
        rival.lateralSpeed = collision.body.lateralSpeed ?? 0;
        positionRival(track, rival, 0);
        impacts.push(...collision.impacts);
      }
    }
  }
  for (let i = 0; i < rivals.length; i += 1) {
    const first = rivals[i]!;
    if (first.finished) continue;
    for (let j = i + 1; j < rivals.length; j += 1) {
      const second = rivals[j]!;
      if (second.finished || Math.abs(first.vertical.y - second.vertical.y) >= 1.4) continue;
      const collision = resolveCarCollision(rivalBody(first), rivalBody(second));
      if (!collision.hit) continue;
      damageAt(first.model,collision.impactSpeed,collision.contactX,collision.contactZ);
      damageAt(second.model,collision.impactSpeed,collision.contactX,collision.contactZ);
      applyRivalBody(track, first, collision.first);
      applyRivalBody(track, second, collision.second);
    }
  }
  return impacts;
}

export function collideWithRival(
  track: BuiltTrack, vehicle: VehicleState, spec: CarSpec, rival: Rival, height = rival.model.root.position.y,
): { vehicle: VehicleState; impactSpeed: number; contactX: number; contactZ: number } {
  const root = rival.model.root;
  if (height >= root.position.y + 1.4 || height + 1.4 <= root.position.y) {
    return { vehicle, impactSpeed: 0, contactX: 0, contactZ: 0 };
  }
  const result = resolveCarCollision(
    { ...vehicle, mass: spec.mass },
    rivalBody(rival),
  );
  if (!result.hit) return { vehicle, impactSpeed: 0, contactX: 0, contactZ: 0 };

  damageAt(rival.model,result.impactSpeed,result.contactX,result.contactZ);
  applyRivalBody(track, rival, result.second);
  return {
    vehicle: { ...vehicle, x: result.first.x, z: result.first.z,
      speed: result.first.speed, lateralSpeed: result.first.lateralSpeed },
    impactSpeed: result.impactSpeed, contactX: result.contactX, contactZ: result.contactZ,
  };
}

export function racePosition(playerDistance: number, rivals: readonly Rival[]): number {
  return 1 + rivals.filter((rival) => rival.distance > playerDistance || rival.finished).length;
}
