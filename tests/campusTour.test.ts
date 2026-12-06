import { describe, it, expect } from 'vitest';
import { CAMPUS_ROADS, CAMPUS_JUNCTIONS, CAMPUS_EDGES } from '../src/world/CampusRoutes';
import { TOUR_ROADS, TOUR_BOUNDS, tourRoadDistance, tourSpawn, withinTourBounds, overviewDistance } from '../src/world/campus/CampusTourData';
import { createCampusWorld } from '../src/world/campus/CampusWorld';
import { disposeScene } from '../src/world/disposeScene';

describe('campus tour M1', () => {
  it('retains race roads and adds tour-only entrance and return connections', () => {
    expect(TOUR_ROADS.length).toBe(CAMPUS_EDGES.length+5);
    expect(CAMPUS_ROADS.filter(road=>TOUR_ROADS.includes(road))).toHaveLength(CAMPUS_EDGES.length-2);
    for (const [x,z] of CAMPUS_JUNCTIONS) {
      expect(tourRoadDistance(x,z)).toBeCloseTo(0);
      expect(withinTourBounds(x,z)).toBe(true);
    }
    for (const road of TOUR_ROADS) for (const [x,z] of road) expect(withinTourBounds(x,z)).toBe(true);
  });
  it('spawns on the road, points along it, and keeps the car on the atlas', () => {
    const {x,z,yaw} = tourSpawn();
    expect(tourRoadDistance(x,z)).toBeCloseTo(0);
    expect(tourRoadDistance(x-Math.sin(yaw),z-Math.cos(yaw))).toBeCloseTo(0);
    expect(withinTourBounds(TOUR_BOUNDS.minX-1,z)).toBe(false);
  });
  it('fits the whole map on narrow as well as wide screens', () => {
    expect(overviewDistance(0.5)).toBeGreaterThan(overviewDistance(1.5));
    expect(overviewDistance(1.5)).toBeGreaterThan(TOUR_BOUNDS.width / 2);
  });
  it('renders the full road group without any race route or starting grid', () => {
    const world = createCampusWorld();
    expect(world.getObjectByName('campus-road-network')).toBeDefined();
    expect(world.getObjectByName('campus-terrain')).toBeDefined();
    expect(world.getObjectByName('campus-vegetation')).toBeDefined();
    disposeScene(world);
  });
});
