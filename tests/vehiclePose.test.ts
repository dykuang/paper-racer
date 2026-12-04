import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { roadPose } from '../src/vehicle/VehiclePose';
import { buildTrack, trackSurface } from '../src/world/TrackBuilder';
import { PAPER_LOOP, TUTORIAL_TRACK } from '../src/world/TrackData';

describe('vehicle pose on the road', () => {
  it('pitches downhill and rolls when the car crosses the slope', () => {
    const track = buildTrack(PAPER_LOOP);
    const sample = track.samples.find((item) => item.tangent.y < -0.15)!;
    const projection = track.project(sample.position);
    const alongYaw = Math.atan2(-projection.tangent.x, -projection.tangent.z);
    const downhill = roadPose(projection, track.def.width / 2, alongYaw);
    expect(downhill.pitch).toBeLessThan(-0.15);
    expect(downhill.roll).toBeCloseTo(0, 5);
    const across = roadPose(projection, track.def.width / 2, alongYaw + Math.PI / 2);
    expect(across.pitch).toBeCloseTo(0, 5);
    expect(Math.abs(across.roll)).toBeGreaterThan(0.15);
    const opposite = roadPose(projection, track.def.width / 2, alongYaw - Math.PI / 2);
    expect(opposite.roll).toBeCloseTo(-across.roll, 5);
  });

  it('aligns the car plane with the road gradient for an angled heading and the sloped verge', () => {
    const track = buildTrack(PAPER_LOOP);
    const sample = track.samples.find((item) => item.tangent.y < -0.15 && item.position.y > 5)!;
    const point = sample.position.clone().addScaledVector(sample.right, track.def.width / 2 + 5);
    const projection = track.project(point);
    const yaw = Math.atan2(-sample.tangent.x, -sample.tangent.z) + 0.7;
    const pose = roadPose(projection, track.def.width / 2, yaw);
    const rotation = new THREE.Euler(pose.pitch, yaw, pose.roll, 'YXZ');
    for (const axis of [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1)]) {
      axis.applyEuler(rotation);
      const gradient = trackSurface(projection, track.def.width / 2, axis.x, axis.z).speed;
      expect(axis.y).toBeCloseTo(gradient, 5);
    }
  });

  it('remains level on the flat tutorial track', () => {
    const track = buildTrack(TUTORIAL_TRACK);
    const projection = track.project(track.samples[100]!.position);
    const pose = roadPose(projection, track.def.width / 2, 1.2);
    expect(pose.pitch).toBeCloseTo(0);
    expect(pose.roll).toBeCloseTo(0);
  });
});
