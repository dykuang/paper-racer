export type VerticalState = { y: number; speed: number; grounded: boolean; airTime?: number };

const GRAVITY = 9.81;
export const MIN_JUMP_SPEED = 12; // 43.2 km/h
const MAX_LAUNCH_SPEED = 4; // ballistic apex <= 0.82 m above the launch point
const MAX_CLEARANCE = 1.35;
export const MAX_AIR_TIME = 0.85;

export function stepVertical(
  state: VerticalState, groundHeight: number, groundSpeed: number, dt: number,
  horizontalSpeed = Infinity,
): VerticalState {
  if (dt <= 0) return state;
  const height=Number.isFinite(groundHeight)?groundHeight:0;
  const gradeSpeed=Number.isFinite(groundSpeed)?groundSpeed:0;
  const grounded = (): VerticalState => ({ y: height, speed: gradeSpeed, grounded: true });
  if(!Number.isFinite(state.y)||!Number.isFinite(state.speed)||state.y<height-.025)return grounded();
  groundHeight=height;groundSpeed=gradeSpeed;
  if (state.grounded) {
    // Slow cars and abrupt changes in bank/grade are absorbed by the suspension.
    // Require actual separation from the next surface, not just a noisy slope derivative.
    if (horizontalSpeed < MIN_JUMP_SPEED) return grounded();
    const launch = Math.min(MAX_LAUNCH_SPEED, state.speed);
    const freeY = state.y + launch * dt - 0.5 * GRAVITY * dt * dt;
    if (launch < 0.35 || state.speed - GRAVITY * dt <= groundSpeed + 0.08 ||
        freeY <= groundHeight + 0.001) return grounded();
    return { y: Math.min(freeY, groundHeight + MAX_CLEARANCE), speed: launch - GRAVITY * dt, grounded: false, airTime: dt };
  }
  // Semi-ballistic motion; extra pull near the clearance cap prevents exaggerated flights
  // over falling road surfaces. Landing consumes downward velocity, without bounce.
  const airTime=(state.airTime??0)+dt;
  if(airTime>=MAX_AIR_TIME || (horizontalSpeed<2.5 && state.y-groundHeight<.25))return grounded();
  const speed = state.speed - GRAVITY * dt;
  const y = state.y + (state.speed + speed) * 0.5 * dt;
  if (y <= groundHeight || (speed < -GRAVITY * MAX_AIR_TIME && y - groundHeight < 0.08)) return grounded();
  if (y >= groundHeight + MAX_CLEARANCE)
    return { y: groundHeight + MAX_CLEARANCE, speed: Math.min(speed, groundSpeed, 0), grounded: false, airTime };
  return { y, speed, grounded: false, airTime };
}
