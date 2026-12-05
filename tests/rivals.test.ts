import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { collideWithRival, createRivals, racePosition, stepRivals } from '../src/game/Rivals';
import { buildTrack } from '../src/world/TrackBuilder';
import { PAPER_LOOP } from '../src/world/TrackData';
import { resolveCarCollision } from '../src/world/colliders';
import { createVehicleState } from '../src/vehicle/Vehicle';
import { PAPER_DART } from '../src/vehicle/carData';
import { ObstacleField, OBSTACLE_RADIUS } from '../src/world/Obstacles';

describe('race opponents', () => {
  it('resolves collisions between rivals and transfers momentum', () => {
    const track = buildTrack(PAPER_LOOP);
    const [first, second] = createRivals(track, new THREE.Group());
    first!.distance = 100;
    second!.distance = 103.4;
    first!.lane = 0;
    second!.lane = 0;
    first!.speed = 20;
    second!.speed = 8;
    stepRivals(track, [first!, second!], new ObstacleField([]), 0);
    expect(first!.speed).toBeLessThan(20);
    expect(second!.speed).toBeGreaterThan(8);
    expect(second!.distance - first!.distance).toBeGreaterThan(4);
    const previous = second!.distance;
    stepRivals(track, [first!, second!], new ObstacleField([]), 1 / 120);
    expect(second!.distance).toBeGreaterThan(previous);
  });

  it('does not collide rivals separated vertically', () => {
    const track = buildTrack(PAPER_LOOP);
    const [first, second] = createRivals(track, new THREE.Group());
    first!.distance = second!.distance = 100;
    first!.lane = second!.lane = 0;
    first!.speed = 20;
    second!.speed = 8;
    first!.vertical = { y: 100, speed: 0, grounded: false };
    stepRivals(track, [first!, second!], new ObstacleField([]), 0);
    expect(first!.speed).toBe(20);
    expect(second!.speed).toBe(8);
    expect(first!.distance).toBe(second!.distance);
  });

  it('does not collide with a rival at a different height', () => {
    const track = buildTrack(PAPER_LOOP);
    const rival = createRivals(track, new THREE.Group())[0]!;
    const root = rival.model.root;
    const vehicle = { ...createVehicleState(root.position.x, root.position.z, root.rotation.y), speed: 20 };
    const distance = rival.distance;
    const result = collideWithRival(track, vehicle, PAPER_DART, rival, root.position.y + 2);
    expect(result.vehicle).toEqual(vehicle);
    expect(rival.distance).toBe(distance);
  });

  it('detects an opposing high-speed collision at fixed-step intervals', () => {
    let first = { x: 0, z: 7, yaw: 0, speed: 60, lateralSpeed: 0, mass: 800 };
    let second = { x: 0, z: -7, yaw: Math.PI, speed: 60, lateralSpeed: 0, mass: 800 };
    let hit = false;
    for (let i = 0; i < 20 && !hit; i += 1) {
      first = { ...first, z: first.z - first.speed / 120 };
      second = { ...second, z: second.z + second.speed / 120 };
      const collision = resolveCarCollision(first, second);
      hit = collision.hit;
      if (hit) expect(collision.impactSpeed).toBeCloseTo(120);
    }
    expect(hit).toBe(true);
  });

  it('start ahead, advance during the race, and stop at the finish', () => {
    const track = buildTrack(PAPER_LOOP);
    const rivals = createRivals(track, new THREE.Group());
    expect(racePosition(0, rivals)).toBe(4);
    const start = rivals[0]!.distance;
    stepRivals(track, rivals, new ObstacleField([]), 1);
    expect(rivals[0]!.distance).toBeGreaterThan(start);
    rivals[0]!.distance = track.length * track.def.laps - 0.1;
    stepRivals(track, rivals, new ObstacleField([]), 1);
    expect(rivals[0]!.finished).toBe(true);
    expect(rivals[0]!.model.root.visible).toBe(false);
    expect(racePosition(track.length * track.def.laps, rivals)).toBe(2);
  });

  it('transfers momentum in a rear-end collision according to mass', () => {
    const first = { x: 0, z: 0, yaw: 0, speed: 20, lateralSpeed: 0, mass: 800 };
    const second = { x: 0, z: -3.4, yaw: 0, speed: 10, lateralSpeed: 0, mass: 1000 };
    const result = resolveCarCollision(first, second);
    expect(result.hit).toBe(true);
    expect(result.impactSpeed).toBeCloseTo(10);
    expect(result.first.speed).toBeLessThan(20);
    expect(result.second.speed).toBeGreaterThan(10);
    expect(result.first.speed * first.mass + result.second.speed * second.mass)
      .toBeCloseTo(first.speed * first.mass + second.speed * second.mass);
    expect(resolveCarCollision(result.first, result.second).hit).toBe(false);
  });

  it('pushes both cars sideways without applying an impulse when moving apart', () => {
    const first = { x: 0, z: 0, yaw: 0, speed: 10, lateralSpeed: 3, mass: 800 };
    const second = { x: 1.7, z: 0, yaw: 0, speed: 10, lateralSpeed: 0, mass: 800 };
    const hit = resolveCarCollision(first, second);
    expect(hit.first.lateralSpeed).toBeLessThan(3);
    expect(hit.second.lateralSpeed).toBeGreaterThan(0);
    const separating = resolveCarCollision({ ...first, lateralSpeed: -3 }, second);
    expect(separating.impactSpeed).toBe(0);
    expect(separating.first.lateralSpeed).toBe(-3);
    expect(separating.second.lateralSpeed).toBe(0);
    expect(resolveCarCollision(first, { ...second, x: 10 }).hit).toBe(false);
  });

  it('separates deeply overlapping parallel and crossing cars', () => {
    const car = { x: 0, z: 0, yaw: 0, speed: 0, lateralSpeed: 0, mass: 800 };
    for (const other of [{ ...car, z: -1 }, { ...car, yaw: Math.PI / 2 }]) {
      const result = resolveCarCollision(car, other);
      expect(result.hit).toBe(true);
      expect(resolveCarCollision(result.first, result.second).hit).toBe(false);
    }
  });

  it('applies the collision to the rival and keeps the response on subsequent steps', () => {
    const track = buildTrack(PAPER_LOOP);
    const rival = createRivals(track, new THREE.Group())[0]!;
    rival.speed = 8;
    const yaw = rival.model.root.rotation.y;
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    const vehicle = { ...createVehicleState(
      rival.model.root.position.x - forwardX * 3.4,
      rival.model.root.position.z - forwardZ * 3.4, yaw,
    ), speed: 20 };
    const impact = collideWithRival(track, vehicle, PAPER_DART, rival);
    expect(impact.impactSpeed).toBeGreaterThan(10);
    expect(impact.vehicle.speed).toBeLessThan(vehicle.speed);
    expect(rival.speed).toBeGreaterThan(8);
    const distance = rival.distance;
    stepRivals(track, [rival], new ObstacleField([]), 0.1);
    expect(rival.distance).toBeGreaterThan(distance);
    expect(rival.speed).toBeGreaterThan(8);
  });

  it('lets rivals break and slow down on obstacles that they fail to avoid', () => {
    const track = buildTrack(PAPER_LOOP);
    const rival = createRivals(track, new THREE.Group())[0]!;
    rival.speed = 20;
    const root = rival.model.root;
    const field = new ObstacleField([{
      type: 'cone', radius: OBSTACLE_RADIUS.cone, yaw: 0, y: root.position.y,
      x: root.position.x - Math.sin(root.rotation.y) * 1.9,
      z: root.position.z - Math.cos(root.rotation.y) * 1.9,
      alongS: rival.distance + 1.9, lateral: rival.lane,
    }]);
    const impacts = stepRivals(track, [rival], field, 0);
    expect(impacts[0]?.destroyed).toBe(true);
    expect(rival.speed).toBeLessThan(20);
    expect(rival.speed).toBeGreaterThan(0);
    expect(field.active).toHaveLength(0);
  });

  it('gives rivals car-dependent competitive straight-line speed targets and throttle',()=>{
    const track=buildTrack(PAPER_LOOP);
    const rivals=createRivals(track,new THREE.Group());
    expect(rivals.every(r=>r.targetSpeed>30 && r.targetSpeed<=r.spec.topSpeed/3.6)).toBe(true);
    stepRivals(track,rivals,new ObstacleField([]),0.1);
    expect(rivals.every(r=>r.throttle>0)).toBe(true);
  });
  it('reduces rival acceleration and braking on a wet track', () => {
    const track = buildTrack(PAPER_LOOP);
    const dry = createRivals(track, new THREE.Group())[0]!;
    const wet = createRivals(track, new THREE.Group())[0]!;
    const field = new ObstacleField([]);
    stepRivals(track, [dry], field, 0.1, 1);
    stepRivals(track, [wet], field, 0.1, 0.75);
    expect(wet.speed).toBeLessThan(dry.speed);
    dry.speed = 35;
    wet.speed = 35;
    stepRivals(track, [dry], field, 0.1, 1);
    stepRivals(track, [wet], field, 0.1, 0.75);
    expect(wet.speed).toBeGreaterThan(dry.speed);
  });
});
