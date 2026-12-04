import { describe, expect, it } from 'vitest';
import { stepVertical, type VerticalState } from '../src/vehicle/VerticalMotion';
import { buildTrack, trackSurface } from '../src/world/TrackBuilder';
import { RACE_TRACKS } from '../src/world/TrackData';

describe('vertical movement over hills', () => {
  it('jumps over race crests at speed, lands on the surface, and stays grounded when slow', () => {
    for (const def of RACE_TRACKS) {
      const track = buildTrack(def);
      const drive = (speed: number) => {
        let state: VerticalState = { y: track.samples[0]!.position.y, speed: 0, grounded: true };
        let maxHeight = 0;
        let airborneSteps = 0;
        let landed = false;
        const duration = track.length / speed;
        let index = 0;
        for (let time = 0; time < duration; time += 1 / 120) {
          const distance = time * speed;
          while (index < track.samples.length - 2 && track.samples[index + 1]!.distance < distance) index += 1;
          const a = track.samples[index]!;
          const b = track.samples[index + 1]!;
          const t = (distance - a.distance) / (b.distance - a.distance);
          const position = a.position.clone().lerp(b.position, t);
          const projection = track.project(position, index);
          const tangent = projection.tangent;
          const surface = trackSurface(projection, def.width / 2, tangent.x * speed, tangent.z * speed);
          const wasAirborne = !state.grounded;
          state = stepVertical(state, surface.height, surface.speed, 1 / 120);
          expect(state.y).toBeGreaterThanOrEqual(surface.height - 1e-8);
          maxHeight = Math.max(maxHeight, state.y - surface.height);
          if (!state.grounded) airborneSteps += 1;
          if (wasAirborne && state.grounded) landed = true;
        }
        return { maxHeight, airborneSteps, landed };
      };
      const fast = drive(30);
      const slow = drive(5);
      expect(fast.maxHeight).toBeGreaterThan(0.5);
      expect(fast.airborneSteps).toBeGreaterThan(20);
      expect(fast.landed).toBe(true);
      expect(slow.maxHeight).toBeLessThan(0.02);
    }
  });
});
