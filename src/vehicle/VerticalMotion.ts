export type VerticalState = { y: number; speed: number; grounded: boolean };

const GRAVITY = 9.81;
export const MIN_JUMP_SPEED = 12; // 43.2 km/h
const MAX_LAUNCH_SPEED = 4; // ballistic apex <= 0.82 m above the launch point
const MAX_CLEARANCE = 1.35;
const MAX_AIR_TIME = 0.7;

export function stepVertical(
  state: VerticalState, groundHeight: number, groundSpeed: number, dt: number,
  horizontalSpeed = Infinity,
): VerticalState {
  if (dt <= 0) return state;
  const grounded = (): VerticalState => ({ y: groundHeight, speed: groundSpeed, grounded: true });
  if (state.grounded) {
    // Slow cars and abrupt changes in bank/grade are absorbed by the suspension.
    // Require actual separation from the next surface, not just a noisy slope derivative.
    if (horizontalSpeed < MIN_JUMP_SPEED) return grounded();
    const launch = Math.min(MAX_LAUNCH_SPEED, state.speed);
    const freeY = state.y + launch * dt - 0.5 * GRAVITY * dt * dt;
    if (launch < 0.35 || state.speed - GRAVITY * dt <= groundSpeed + 0.08 ||
        freeY <= groundHeight + 0.001) return grounded();
    return { y: Math.min(freeY, groundHeight + MAX_CLEARANCE), speed: launch - GRAVITY * dt, grounded: false };
  }
  // Semi-ballistic motion; extra pull near the clearance cap prevents exaggerated flights
  // over falling road surfaces. Landing consumes downward velocity, without bounce.
  const speed = state.speed - GRAVITY * dt;
  const y = state.y + (state.speed + speed) * 0.5 * dt;
  if (y <= groundHeight || (speed < -GRAVITY * MAX_AIR_TIME && y - groundHeight < 0.08)) return grounded();
  if (y >= groundHeight + MAX_CLEARANCE)
    return { y: groundHeight + MAX_CLEARANCE, speed: Math.min(speed, groundSpeed, 0), grounded: false };
  return { y, speed, grounded: false };
}
