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
export const REVERSE_ACCEL = 6000;
export const ENGINE_BRAKE = 2.5;
export const HANDBRAKE_DECEL = 6;
export const HANDBRAKE_YAW_GAIN = 1.6;
export const MAX_GEAR = 5;
export const REVERSE_GEAR = -1;
export const DIRECTION_SHIFT_SPEED = 0.3;
const ENGINE_FORCE_SCALE = 0.48;
const MAX_LATERAL_ACCEL = 11;
const GEAR_LIMITS = [0.28, 0.44, 0.62, 0.81, 1] as const;
const GEAR_POWER = [1, 0.86, 0.73, 0.62, 0.53] as const;

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

export function automaticGear(current: number, speed: number, topSpeed: number): number {
  if (current === REVERSE_GEAR) return current;
  let gear = clamp(Math.trunc(current),1,MAX_GEAR);
  const ratio = Math.max(0,speed) / Math.max(1,topSpeed);
  while (gear < MAX_GEAR && ratio >= GEAR_LIMITS[gear-1]! * 0.88) gear++;
  while (gear > 1 && ratio < GEAR_LIMITS[gear-2]! * 0.72) gear--;
  return gear;
}

export function selectDirection(gear: number, speed: number, grounded: boolean): number {
  return grounded && Math.abs(speed) <= DIRECTION_SHIFT_SPEED ? (gear === REVERSE_GEAR ? 1 : REVERSE_GEAR) : gear;
}

export function driftAngle(state: Pick<VehicleState,'speed'|'lateralSpeed'>): number {
  return Math.atan2(Math.abs(state.lateralSpeed), Math.max(0.01,Math.abs(state.speed))) * 180 / Math.PI;
}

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
  const reverseHold = 0; // retained in saved/test state shape; no brake-to-reverse timer
  const engineBrake = ENGINE_BRAKE * (Math.abs(context.lateralOffset) > context.halfWidth ? 2.2 : 1);
  const offRoad = Math.abs(context.lateralOffset) > context.halfWidth;
  const effectiveTopSpeed = spec.topSpeed / 3.6;
  const grip = context.airborne ? 0 : clamp(context.grip ?? 1, 0.3, 1);
  const reverse = context.gear === REVERSE_GEAR;
  const direction = reverse ? -1 : 1;
  // A tiny rollback after a recovery must not alternate forever between
  // braking against the selected gear and gravity pulling the car back.
  const hillStart=!context.airborne&&!offRoad&&input.brake<=.01&&input.throttle>.01&&Math.abs(speed)<3&&(context.gear===1||reverse||context.gear===undefined);
  if(hillStart&&speed*direction<0&&Math.abs(speed)<.3)speed=0;
  const gear = context.gear === undefined || reverse ? undefined : clamp(Math.trunc(context.gear), 1, MAX_GEAR);
  const gearLimit = gear === undefined ? effectiveTopSpeed : effectiveTopSpeed * GEAR_LIMITS[gear - 1]!;

  if (!context.airborne) {
    if (input.brake > 0.01) {
      speed -= Math.sign(speed) * Math.min(Math.abs(speed), spec.brakeForce / spec.mass * input.brake * grip * dt);
    } else if (input.throttle > 0.01) {
      if (speed * direction < 0) {
        // Never apply a drive impulse through zero while rolling the opposite way.
        speed -= Math.sign(speed) * Math.min(Math.abs(speed), spec.brakeForce / spec.mass * grip * dt);
      } else if (reverse) {
        speed -= REVERSE_ACCEL / spec.mass * input.throttle * grip * dt;
      } else {
        const power = gear === undefined ? 1 : GEAR_POWER[gear - 1]!;
        const limiter = gear === undefined ? 1 : clamp((gearLimit - speed) / 2, 0, 1);
        speed += spec.engineForce / spec.mass * ENGINE_FORCE_SCALE * input.throttle * power * limiter * grip * dt;
      }
    } else {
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
  let slopeDelta = 9.81 * (context.slope ?? 0) * dt;
  if(hillStart&&slopeDelta*direction>0){
    const drive=(reverse?REVERSE_ACCEL:spec.engineForce*ENGINE_FORCE_SCALE)/spec.mass*input.throttle*grip*dt;
    const blend=clamp(1-Math.abs(state.speed)/3,0,1);
    slopeDelta=direction*Math.min(Math.abs(slopeDelta),Math.abs(slopeDelta)*(1-blend)+drive*.55*blend);
  }
  // Service brake holds a stopped car on a slope, rather than allowing it to roll through zero.
  if (!context.airborne && input.brake > 0.01 && Math.abs(speed) <= Math.abs(slopeDelta)) speed = 0;
  else speed -= slopeDelta;
  speed = clamp(speed, -MAX_REVERSE, effectiveTopSpeed);

  const speedRatio = clamp(Math.abs(speed) / (spec.topSpeed / 3.6), 0, 1);
  const lowSpeed = clamp(1 - Math.abs(speed) / 12, 0, 1);
  const steering = state.steering + (input.steer - state.steering) * (1 - Math.exp(-(3.5 + 4 * lowSpeed) * dt));
  const steerAngle = spec.maxSteerDeg * Math.PI / 180 * steering * (1 - 0.75 * speedRatio) * (0.7 + 0.28 * lowSpeed);
  let targetYawRate = speed / spec.wheelbase * Math.tan(steerAngle);
  const maxYawRate = MAX_LATERAL_ACCEL * grip / Math.max(Math.abs(speed), 3);
  targetYawRate = clamp(targetYawRate, -maxYawRate, maxYawRate);
  if (input.handbrake) {
    const braking = input.throttle > 0.01 ? 0.4 : 1;
    speed -= Math.sign(speed) * Math.min(Math.abs(speed), HANDBRAKE_DECEL * braking * grip * dt);
    if (!reverse && speed > 4) targetYawRate *= HANDBRAKE_YAW_GAIN;
  }
  const yawRate = state.yawRate + (targetYawRate - state.yawRate) * (1 - Math.exp(-(4 + 3 * lowSpeed) * dt));

  const wetSlip = -speed * yawRate * (1 - grip) * 1.6;
  const drifting = input.handbrake && speed > 4 && Math.abs(steering) > 0.12 && !context.airborne;
  const handbrakeSlip = drifting ? -Math.sign(steering) * Math.min(8, speed * 0.37 * Math.abs(steering) + Math.abs(yawRate) * 1.5) : 0;
  const lateralTarget = clamp(wetSlip + handbrakeSlip, -8, 8);
  const lateralResponse = (drifting ? 5 : 6.5) * grip;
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
