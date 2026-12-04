import { trackSurface, type TrackProjection } from '../world/TrackBuilder';

export function roadPose(projection: TrackProjection, halfWidth: number, yaw: number): {
  pitch: number; roll: number;
} {
  const forwardX = -Math.sin(yaw);
  const forwardZ = -Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  const forwardGrade = trackSurface(projection, halfWidth, forwardX, forwardZ).speed;
  const rightGrade = trackSurface(projection, halfWidth, rightX, rightZ).speed;
  const pitch = Math.atan(forwardGrade);
  return { pitch, roll: Math.atan(rightGrade * Math.cos(pitch)) };
}
