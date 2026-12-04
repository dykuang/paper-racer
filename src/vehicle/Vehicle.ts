import type { CarSpec } from './carData';

export type ControlState = {
  steer: number;
  throttle: number;
  brake: number;
  handbrake: boolean;
  steerSource?: 'keyboard' | 'hand' | 'touch' | 'none';
  handSteer?: number;
};

export type VehicleState = {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  reverseHold: number;
  lateralSpeed: number;
  steering: number;
  yawRate: number;
};

export type PhysicsContext = {
  lateralOffset: number;
  halfWidth: number;
  slope?: number;
  grip?: number;
  gear?: number;
  airborne?: boolean;
};

export const MAX_REVERSE = 8;
export const REVERSE_HOLD_S = 0.35;
export const REVERSE_ACCEL = 6000;
export const ENGINE_BRAKE = 2.5;
export const HANDBRAKE_DECEL = 6;
export const HANDBRAKE_YAW_GAIN = 1.6;
export const MAX_GEAR = 5;
const ENGINE_FORCE_SCALE = 0.48;
const MAX_LATERAL_ACCEL = 11;
const GEAR_LIMITS = [0.28, 0.44, 0.62, 0.81, 1] as const;
const GEAR_POWER = [1, 0.86, 0.73, 0.62, 0.53] as const;

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

export function createVehicleState(x = 0, z = 0, yaw = 0): VehicleState {
  return { x, z, yaw, speed: 0, reverseHold: 0, lateralSpeed: 0, steering: 0, yawRate: 0 };
}

export function stepVehicle(
  state: VehicleState,
  input: ControlState,
  spec: CarSpec,
  dt: number,
  context: PhysicsContext = { lateralOffset: 0, halfWidth: Number.POSITIVE_INFINITY },
): VehicleState {
  let speed = state.speed;
  let reverseHold = state.reverseHold;
  const engineBrake = ENGINE_BRAKE * (Math.abs(context.lateralOffset) > context.halfWidth ? 2.2 : 1);
  const offRoad = Math.abs(context.lateralOffset) > context.halfWidth;
  const effectiveTopSpeed = spec.topSpeed / 3.6;
  const grip = context.airborne ? 0 : clamp(context.grip ?? 1, 0.3, 1);
  const gear = context.gear === undefined ? undefined : clamp(Math.trunc(context.gear), 1, MAX_GEAR);
  const gearLimit = gear === undefined ? effectiveTopSpeed : effectiveTopSpeed * GEAR_LIMITS[gear - 1]!;

  if (context.airborne) {
    reverseHold = 0;
  } else if (input.brake > 0.01) {
    if (speed > 0.5) {
      speed = Math.max(0, speed - spec.brakeForce / spec.mass * input.brake * grip * dt);
      reverseHold = 0;
    } else if (speed < 0 && reverseHold > REVERSE_HOLD_S) {
      reverseHold += dt;
      speed -= REVERSE_ACCEL / spec.mass * input.brake * grip * dt;
    } else {
      speed = 0;
      reverseHold += dt;
      if (reverseHold > REVERSE_HOLD_S) {
        speed -= REVERSE_ACCEL / spec.mass * input.brake * grip * dt;
      }
    }
  } else {
    reverseHold = 0;
    if (input.throttle > 0.01) {
      const power = gear === undefined ? 1 : GEAR_POWER[gear - 1]!;
      const limiter = gear === undefined ? 1 : clamp((gearLimit - speed) / 2, 0, 1);
      speed += spec.engineForce / spec.mass * ENGINE_FORCE_SCALE * input.throttle * power * limiter * grip * dt;
    } else if (Math.abs(speed) > 0) {
      speed -= Math.sign(speed) * Math.min(Math.abs(speed), engineBrake * dt);
    }
  }

  const resistance = (
    spec.dragCoef * speed * Math.abs(speed) + spec.rollResist * speed
  ) / spec.mass;
  const beforeResistance = speed;
  speed -= resistance * dt;
  if (beforeResistance !== 0 && Math.sign(speed) !== Math.sign(beforeResistance)) speed = 0;
  if (offRoad && !context.airborne) {
    speed -= Math.sign(speed) * Math.min(Math.abs(speed), (2 + Math.abs(speed) * 0.12) * dt);
  }
  speed -= 9.81 * (context.slope ?? 0) * dt;
  speed = clamp(speed, -MAX_REVERSE, effectiveTopSpeed);

  const speedRatio = clamp(Math.abs(speed) / (spec.topSpeed / 3.6), 0, 1);
  const steering = state.steering + (input.steer - state.steering) * (1 - Math.exp(-3.5 * dt));
  const steerAngle = spec.maxSteerDeg * Math.PI / 180 * steering * (1 - 0.75 * speedRatio) * 0.7;
  let targetYawRate = speed / spec.wheelbase * Math.tan(steerAngle);
  const maxYawRate = MAX_LATERAL_ACCEL * grip / Math.max(Math.abs(speed), 3);
  targetYawRate = clamp(targetYawRate, -maxYawRate, maxYawRate);
  if (input.handbrake) {
    const braking = input.throttle > 0.01 ? 0.4 : 1;
    speed -= Math.sign(speed) * Math.min(Math.abs(speed), HANDBRAKE_DECEL * braking * grip * dt);
    targetYawRate *= HANDBRAKE_YAW_GAIN;
  }
  const yawRate = state.yawRate + (targetYawRate - state.yawRate) * (1 - Math.exp(-4 * dt));

  const wetSlip = -speed * yawRate * (1 - grip) * 1.6;
  const handbrakeSlip = input.handbrake && Math.abs(speed) > 2
    ? -yawRate * spec.wheelbase * 0.5 : 0;
  const lateralTarget = clamp(wetSlip + handbrakeSlip, -6, 6);
  const lateralResponse = (input.handbrake ? 6 : 9) * grip;
  let lateralSpeed = state.lateralSpeed +
    (lateralTarget - state.lateralSpeed) * (1 - Math.exp(-lateralResponse * dt));
  if (Math.abs(lateralSpeed) < 0.005) lateralSpeed = 0;

  const yaw = state.yaw - yawRate * dt;
  return {
    x: state.x - Math.sin(yaw) * speed * dt + Math.cos(yaw) * lateralSpeed * dt,
    z: state.z - Math.cos(yaw) * speed * dt - Math.sin(yaw) * lateralSpeed * dt,
    yaw,
    speed,
    reverseHold,
    lateralSpeed,
    steering,
    yawRate,
  };
}
