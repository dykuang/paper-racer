export const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

export type HandCalibration = { x: number; y: number };
export type HandPoint = { x: number; y: number };
export type HandGesture = 'neutral' | 'throttle' | 'brake';

export function mapHandPosition(position: HandPoint, neutral: HandCalibration): number {
  const horizontal = (neutral.x - position.x) / 0.32;
  return remapDeadzone(horizontal, 0.16);
}

export function classifyHandGesture(landmarks: readonly HandPoint[]): HandGesture {
  if (landmarks.length < 21) return 'neutral';
  const wrist = landmarks[0]!;
  const middleBase = landmarks[9]!;
  const palmLength = Math.hypot(middleBase.x - wrist.x, middleBase.y - wrist.y);
  if (palmLength < 0.001) return 'neutral';
  const foldedTips = [8, 12, 16, 20].filter((index) => {
    const tip = landmarks[index]!;
    return Math.hypot(tip.x - wrist.x, tip.y - wrist.y) < palmLength * 1.35;
  }).length;
  const thumbTip = landmarks[4]!;
  const thumbUp = thumbTip.y < wrist.y - palmLength * 0.55 &&
    Math.hypot(thumbTip.x - wrist.x, thumbTip.y - wrist.y) > palmLength * 1.4;
  if (foldedTips >= 3 && thumbUp) return 'throttle';
  return foldedTips >= 3 ? 'brake' : 'neutral';
}

export function wrapToPi(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

export function steeringAngle(dx: number, dy: number): number {
  return Math.atan2(dy, dx);
}

export function remapDeadzone(value: number, deadzone = 0.08): number {
  const magnitude = Math.abs(value);
  if (magnitude <= deadzone) return 0;
  return Math.sign(value) * clamp((magnitude - deadzone) / (1 - deadzone), 0, 1);
}

export function mapWheelAngle(angle: number, neutral: number): number {
  return remapDeadzone(clamp(wrapToPi(angle - neutral) / (Math.PI / 2), -1, 1));
}

export function releaseToCenter(value: number, elapsed: number, tau = 0.12): number {
  return value * Math.exp(-elapsed / tau);
}
