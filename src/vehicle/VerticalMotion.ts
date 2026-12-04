export type VerticalState = { y: number; speed: number; grounded: boolean };

const GRAVITY = 9.81;

export function stepVertical(
  state: VerticalState, groundHeight: number, groundSpeed: number, dt: number,
): VerticalState {
  if (state.grounded && state.speed - GRAVITY * dt <= groundSpeed + 0.02) {
    return { y: groundHeight, speed: groundSpeed, grounded: true };
  }
  const speed = state.speed - GRAVITY * dt;
  const y = state.y + (state.speed + speed) * 0.5 * dt;
  if (y <= groundHeight) return { y: groundHeight, speed: groundSpeed, grounded: true };
  return { y, speed, grounded: false };
}
