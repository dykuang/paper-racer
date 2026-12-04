import { describe, expect, it } from 'vitest';
import { buildTrack } from '../src/world/TrackBuilder';
import { PAPER_LOOP, TUTORIAL_TRACK } from '../src/world/TrackData';
import { mapPoint, mapTransform } from '../src/ui/MiniMap';

describe('minimap projection', () => {
  it('fits sampled race and tutorial tracks while preserving their shape', () => {
    for (const def of [PAPER_LOOP, TUTORIAL_TRACK]) {
      const points = buildTrack(def).samples.map((sample) => sample.position);
      const transform = mapTransform(points);
      for (const point of points) {
        const mapped = mapPoint(point, transform);
        expect(mapped.x).toBeGreaterThanOrEqual(16 - 1e-8);
        expect(mapped.x).toBeLessThanOrEqual(176 + 1e-8);
        expect(mapped.y).toBeGreaterThanOrEqual(16 - 1e-8);
        expect(mapped.y).toBeLessThanOrEqual(176 + 1e-8);
      }
      const origin = mapPoint({ x: 0, z: 0 }, transform);
      const east = mapPoint({ x: 10, z: 0 }, transform);
      const south = mapPoint({ x: 0, z: 10 }, transform);
      expect(east.x - origin.x).toBeCloseTo(south.y - origin.y);
    }
  });
});
