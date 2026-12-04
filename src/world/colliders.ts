export type Circle = { x: number; z: number; radius: number };

export type BodyState = { x: number; z: number; yaw: number; speed: number; lateralSpeed?: number };

export type CollisionResult = {
  x: number;
  z: number;
  speed: number;
  lateralSpeed: number;
  hit: boolean;
  impactSpeed: number;
  contactX: number;
  contactZ: number;
};

export const CAR_CIRCLE_RADIUS = 1.12;
export const CAR_CIRCLE_OFFSET = 1;
export const COLLISION_SPEED_RETAIN = 0.55;

const BROAD_PHASE = 4;

export type MovingCar = BodyState & { lateralSpeed: number; mass: number };

export type CarCollision = {
  first: MovingCar;
  second: MovingCar;
  hit: boolean;
  impactSpeed: number;
  contactX: number;
  contactZ: number;
};

/** Resolve two equal-width car capsules with a mass-weighted, inelastic impulse. */
export function resolveCarCollision(first: MovingCar, second: MovingCar): CarCollision {
  const forward = (yaw: number): [number, number] => [-Math.sin(yaw), -Math.cos(yaw)];
  const [afX, afZ] = forward(first.yaw);
  const [bfX, bfZ] = forward(second.yaw);
  const arX = Math.cos(first.yaw);
  const arZ = -Math.sin(first.yaw);
  const brX = Math.cos(second.yaw);
  const brZ = -Math.sin(second.yaw);
  const avX = afX * first.speed + arX * first.lateralSpeed;
  const avZ = afZ * first.speed + arZ * first.lateralSpeed;
  const bvX = bfX * second.speed + brX * second.lateralSpeed;
  const bvZ = bfZ * second.speed + brZ * second.lateralSpeed;

  // Closest points on the two axle-to-axle line segments.
  const dx = first.x - afX * CAR_CIRCLE_OFFSET - (second.x - bfX * CAR_CIRCLE_OFFSET);
  const dz = first.z - afZ * CAR_CIRCLE_OFFSET - (second.z - bfZ * CAR_CIRCLE_OFFSET);
  const ux = afX * 2 * CAR_CIRCLE_OFFSET;
  const uz = afZ * 2 * CAR_CIRCLE_OFFSET;
  const vx = bfX * 2 * CAR_CIRCLE_OFFSET;
  const vz = bfZ * 2 * CAR_CIRCLE_OFFSET;
  const a = ux * ux + uz * uz;
  const b = ux * vx + uz * vz;
  const c = vx * vx + vz * vz;
  const d = ux * dx + uz * dz;
  const e = vx * dx + vz * dz;
  const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));
  const denominator = a * c - b * b;
  let t = denominator > 1e-8 ? clamp01((b * e - c * d) / denominator) : 0;
  let u = (b * t + e) / c;
  if (u < 0 || u > 1) {
    u = clamp01(u);
    t = clamp01((b * u - d) / a);
  }
  const closestX = dx + ux * t - vx * u;
  const closestZ = dz + uz * t - vz * u;
  const distance = Math.hypot(closestX, closestZ);
  const minDistance = CAR_CIRCLE_RADIUS * 2;
  if (distance >= minDistance) {
    return { first, second, hit: false, impactSpeed: 0, contactX: 0, contactZ: 0 };
  }

  let nx = closestX;
  let nz = closestZ;
  let penetration = minDistance - distance;
  if (distance < 1e-8) {
    const centerX = first.x - second.x;
    const centerZ = first.z - second.z;
    const centerLength = Math.hypot(centerX, centerZ);
    const axes: Array<[number, number]> = [[arX, arZ], [brX, brZ]];
    if (centerLength > 1e-8) axes.push([centerX / centerLength, centerZ / centerLength]);
    penetration = Number.POSITIVE_INFINITY;
    for (const [axisX, axisZ] of axes) {
      const projection = centerX * axisX + centerZ * axisZ;
      const overlap = minDistance + CAR_CIRCLE_OFFSET * (
        Math.abs(afX * axisX + afZ * axisZ) + Math.abs(bfX * axisX + bfZ * axisZ)
      ) - Math.abs(projection);
      if (overlap < penetration) {
        penetration = overlap;
        const sign = projection < 0 ? -1 : 1;
        nx = axisX * sign;
        nz = axisZ * sign;
      }
    }
  }
  const normalLength = Math.hypot(nx, nz);
  nx /= normalLength;
  nz /= normalLength;
  const invA = 1 / first.mass;
  const invB = 1 / second.mass;
  const invTotal = invA + invB;
  const correction = (penetration + 1e-6) / invTotal;
  const relativeNormal = (avX - bvX) * nx + (avZ - bvZ) * nz;
  const impactSpeed = Math.max(0, -relativeNormal);
  const impulse = impactSpeed * 1.15 / invTotal;
  const nextAvX = avX + nx * impulse * invA;
  const nextAvZ = avZ + nz * impulse * invA;
  const nextBvX = bvX - nx * impulse * invB;
  const nextBvZ = bvZ - nz * impulse * invB;
  return {
    first: {
      ...first, x: first.x + nx * correction * invA, z: first.z + nz * correction * invA,
      speed: nextAvX * afX + nextAvZ * afZ, lateralSpeed: nextAvX * arX + nextAvZ * arZ,
    },
    second: {
      ...second, x: second.x - nx * correction * invB, z: second.z - nz * correction * invB,
      speed: nextBvX * bfX + nextBvZ * bfZ, lateralSpeed: nextBvX * brX + nextBvZ * brZ,
    },
    hit: true,
    impactSpeed,
    contactX: second.x - bfX * CAR_CIRCLE_OFFSET + vx * u + nx * CAR_CIRCLE_RADIUS,
    contactZ: second.z - bfZ * CAR_CIRCLE_OFFSET + vz * u + nz * CAR_CIRCLE_RADIUS,
  };
}

/**
 * A capsule between the axles approximates the car. Overlaps are pushed out along the contact
 * normal, the velocity component into the obstacle is removed, then the remaining speed is cut.
 * Forward is (-sin yaw, -cos yaw), matching the vehicle model.
 */
export function resolveCircleCollisions(
  body: BodyState,
  obstacles: readonly Circle[],
): CollisionResult {
  const fx = -Math.sin(body.yaw);
  const fz = -Math.cos(body.yaw);
  let x = body.x;
  let z = body.z;
  const rx = Math.cos(body.yaw);
  const rz = -Math.sin(body.yaw);
  let vx = fx * body.speed + rx * (body.lateralSpeed ?? 0);
  let vz = fz * body.speed + rz * (body.lateralSpeed ?? 0);
  let hit = false;
  let impactSpeed = 0;
  let contactX = x;
  let contactZ = z;

  for (let pass = 0; pass < 32; pass += 1) {
    let touched = false;
    for (const obstacle of obstacles) {
      if (Math.abs(obstacle.x - x) > BROAD_PHASE || Math.abs(obstacle.z - z) > BROAD_PHASE) continue;
      const relX = obstacle.x - x;
      const relZ = obstacle.z - z;
      const longitudinal = Math.max(-CAR_CIRCLE_OFFSET, Math.min(CAR_CIRCLE_OFFSET, relX * fx + relZ * fz));
      const dx = x + fx * longitudinal - obstacle.x;
      const dz = z + fz * longitudinal - obstacle.z;
      const minDistance = CAR_CIRCLE_RADIUS + obstacle.radius;
      const distance = Math.hypot(dx, dz);
      if (distance >= minDistance) continue;
      const nx = distance > 1e-6 ? dx / distance : rx;
      const nz = distance > 1e-6 ? dz / distance : rz;
      const push = minDistance - distance + 1e-7;
      x += nx * push;
      z += nz * push;
      const into = vx * nx + vz * nz;
      if (into < 0) {
        vx -= nx * into;
        vz -= nz * into;
        if (-into > impactSpeed) {
          impactSpeed = -into;
          contactX = obstacle.x + nx * obstacle.radius;
          contactZ = obstacle.z + nz * obstacle.radius;
        }
      }
      if (!hit && impactSpeed === 0) {
        contactX = obstacle.x + nx * obstacle.radius;
        contactZ = obstacle.z + nz * obstacle.radius;
      }
      hit = true;
      touched = true;
    }
    if (!touched) break;
  }

  const speed = (vx * fx + vz * fz) * (hit ? COLLISION_SPEED_RETAIN : 1);
  const lateralSpeed = (vx * rx + vz * rz) * (hit ? COLLISION_SPEED_RETAIN : 1);
  return { x, z, speed, lateralSpeed, hit, impactSpeed, contactX, contactZ };
}
