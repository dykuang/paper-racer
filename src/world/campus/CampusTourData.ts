import { CAMPUS_ROADS, campusRoadDistance } from '../CampusRoutes';

export const TOUR_ROAD_WIDTH = 14;
export const TOUR_TOP_SPEED = 36; // km/h, independent of race tuning
export const TOUR_PADDING = 50;
export const TOUR_ROADS = CAMPUS_ROADS;

export function campusBounds(roads: readonly (readonly [number, number][])[] = TOUR_ROADS) {
  const points = roads.flat();
  const minX = Math.min(...points.map(p => p[0])) - TOUR_PADDING;
  const maxX = Math.max(...points.map(p => p[0])) + TOUR_PADDING + 150; // east coast paper strip
  const minZ = Math.min(...points.map(p => p[1])) - TOUR_PADDING;
  const maxZ = Math.max(...points.map(p => p[1])) + TOUR_PADDING;
  return { minX, maxX, minZ, maxZ, x: (minX + maxX) / 2, z: (minZ + maxZ) / 2,
    width: maxX - minX, depth: maxZ - minZ };
}

export const TOUR_BOUNDS = campusBounds();

export function tourRoadDistance(x: number, z: number): number {
  return Math.min(...TOUR_ROADS.map(road => campusRoadDistance(x, z, road)));
}

export function tourSpawn() {
  const [a, b] = TOUR_ROADS[0]!;
  return { x: a![0], z: a![1], yaw: Math.atan2(a![0] - b![0], a![1] - b![1]) };
}

export function withinTourBounds(x: number, z: number) {
  const b = TOUR_BOUNDS;
  return x >= b.minX + 3 && x <= b.maxX - 3 && z >= b.minZ + 3 && z <= b.maxZ - 3;
}

// Bounding sphere fit in both portrait and landscape, independent of renderer resolution.
export function overviewDistance(aspect: number, verticalFov = 42): number {
  const half = verticalFov * Math.PI / 360;
  const horizontal = Math.atan(Math.tan(half) * Math.max(0.1, aspect));
  return Math.hypot(TOUR_BOUNDS.width, TOUR_BOUNDS.depth) / 2 / Math.sin(Math.min(half, horizontal)) * 1.08;
}
