import { describe, expect, it } from 'vitest';
import { CAMPUS_EDGES, CAMPUS_ROUTES, selectCampusRoute } from '../src/world/CampusRoutes';
import { SYSU_ZHUHAI, PAPER_LOOP, getTrackDef, resolveRaceTrack } from '../src/world/TrackData';
import { buildTrack } from '../src/world/TrackBuilder';
import { bestLapKey } from '../src/game/Settings';
import { generateObstacles } from '../src/world/Obstacles';

describe('SYSU Zhuhai seeded campus routes', () => {
  it('enumerates distinct simple cycles on connected roads in both directions', () => {
    expect(CAMPUS_ROUTES).toHaveLength(20);
    expect(new Set(CAMPUS_ROUTES.map((route) => route.id)).size).toBe(CAMPUS_ROUTES.length);
    for (const route of CAMPUS_ROUTES) {
      expect(new Set(route.nodes).size).toBe(route.nodes.length);
      for (let i = 0; i < route.nodes.length; i += 1) {
        const a = route.nodes[i];
        const b = route.nodes[(i + 1) % route.nodes.length];
        expect(CAMPUS_EDGES.some(([x, y]) => (a === x && b === y) || (a === y && b === x))).toBe(true);
      }
    }
  });

  it('reproduces geometry, record IDs and obstacles for the same seed', () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 256; seed += 1) {
      const a = resolveRaceTrack(getTrackDef(SYSU_ZHUHAI.id), seed);
      const b = resolveRaceTrack(a, seed);
      expect(a).toEqual(b);
      expect(a.layoutId).toBe(selectCampusRoute(seed).id);
      seen.add(a.layoutId!);
    }
    expect(seen.size).toBe(CAMPUS_ROUTES.length);
    const a = buildTrack(resolveRaceTrack(SYSU_ZHUHAI, 123));
    const b = buildTrack(resolveRaceTrack(SYSU_ZHUHAI, 123));
    expect(generateObstacles(a, 123)).toEqual(generateObstacles(b, 123));
    expect(resolveRaceTrack(PAPER_LOOP, 123)).toBe(PAPER_LOOP);
    expect(new Set(CAMPUS_ROUTES.map((route) => bestLapKey('driver', route.id))).size).toBe(CAMPUS_ROUTES.length);
  });

  it('builds every direction as a closed, separated and finite race course', () => {
    for (const route of CAMPUS_ROUTES) {
      const track = buildTrack({ ...SYSU_ZHUHAI, points: route.points });
      expect(track.length).toBeGreaterThan(500);
      expect(track.samples[0]!.position.distanceTo(track.samples.at(-1)!.position)).toBeLessThan(0.5);
      for (let i = 0; i < 1000; i += 8) {
        const a = track.samples[i]!;
        expect(Number.isFinite(a.position.x + a.position.y + a.position.z)).toBe(true);
        for (let j = i + 8; j < 1000; j += 8) {
          const b = track.samples[j]!;
          const along = Math.min(b.distance - a.distance, track.length - (b.distance - a.distance));
          if (along < 50) continue;
          expect(Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z)).toBeGreaterThan(SYSU_ZHUHAI.width + 3);
        }
      }
    }
  });
});
