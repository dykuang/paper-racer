import { describe, expect, it } from 'vitest';
import { buildTrack } from '../src/world/TrackBuilder';
import { RACE_TRACKS, TUTORIAL_TRACK } from '../src/world/TrackData';
import * as THREE from 'three';
import { generateObstacles, largestGap, ObstacleField, OBSTACLE_RADIUS, type ObstacleType } from '../src/world/Obstacles';
import { resolveCircleCollisions } from '../src/world/colliders';

describe('seeded obstacles', () => {
  it('reproduces layouts for each seed and keeps the tutorial empty', () => {
    for (const def of RACE_TRACKS) {
      const track = buildTrack(def);
      expect(generateObstacles(track, 123)).toEqual(generateObstacles(track, 123));
      expect(generateObstacles(track, 123)).not.toEqual(generateObstacles(track, 124));
      expect(generateObstacles(track, 123).length).toBeGreaterThan(0);
    }
    expect(generateObstacles(buildTrack(TUTORIAL_TRACK), 123)).toEqual([]);
  });

  // Keep all 100 seeds and assertions, but isolate track workloads so one slow
  // CI worker does not time out the aggregate of every track.
  for (const [index,def] of RACE_TRACKS.entries()) it('preserves a 3.5 m passage, obstacle spacing, and checkpoint clearances (track '+index+')', () => {
      const track = buildTrack(def);
      for (let seed = 0; seed < 100; seed += 1) {
        const groups = new Map<number, ReturnType<typeof generateObstacles>>();
        for (const obstacle of generateObstacles(track, seed)) {
          expect(obstacle.alongS).toBeGreaterThanOrEqual(25);
          expect(obstacle.alongS).toBeLessThanOrEqual(track.length - 25);
          for (let k = 1; k < 8; k += 1) {
            expect(Math.abs(obstacle.alongS - k * track.length / 8)).toBeGreaterThanOrEqual(8);
          }
          const group = groups.get(obstacle.alongS) ?? [];
          group.push(obstacle);
          groups.set(obstacle.alongS, group);
        }
        const positions = [...groups.keys()];
        for (let i = 0; i < positions.length; i += 1) {
          const group = groups.get(positions[i]!)!;
          expect(group.length).toBeLessThanOrEqual(2);
          expect(largestGap(def.width / 2, group)).toBeGreaterThanOrEqual(3.5);
          if (group.length === 2) expect(Math.abs(group[0]!.lateral - group[1]!.lateral)).toBeGreaterThanOrEqual(4);
          if (i > 0) expect(positions[i]! - positions[i - 1]!).toBeGreaterThanOrEqual(6);
        }
      }
  },15000);
});

describe('car obstacle collisions', () => {
  it('covers the center of the car body and stops fast approaches at fixed-step speeds', () => {
    const side = resolveCircleCollisions({ x: 0, z: 0, yaw: 0, speed: 0, lateralSpeed: 5 },
      [{ x: 1.4, z: 0, radius: 0.35 }]);
    expect(side.hit).toBe(true);
    expect(side.impactSpeed).toBeGreaterThan(0);
    expect(side.lateralSpeed).toBeCloseTo(0);
    let z = 5;
    let impact = false;
    for (let i = 0; i < 30 && !impact; i += 1) {
      z -= 60 / 120;
      const result = resolveCircleCollisions({ x: 0, z, yaw: 0, speed: 60 },
        [{ x: 0, z: 0, radius: 0.35 }]);
      impact = result.hit;
      if (impact) expect(result.speed).toBeCloseTo(0);
    }
    expect(impact).toBe(true);
  });

  it('ignores obstacles below or above an airborne car but collides at overlapping heights', () => {
    const field = new ObstacleField([{
      type: 'cone', x: 0, z: -2, y: 0, radius: OBSTACLE_RADIUS.cone, yaw: 0, alongS: 30, lateral: 0,
    }]);
    const body = { x: 0, z: 0, yaw: 0, speed: 10 };
    expect(field.collide(body, 1.1).impacts).toHaveLength(0);
    expect(field.collide(body, -1.5).impacts).toHaveLength(0);
    expect(field.collide(body, 0.5).impacts[0]?.destroyed).toBe(true);
  });

  it('pushes a head-on impact out and removes inward velocity', () => {
    const obstacle = { x: 0, z: -2, radius: 0.6 };
    const result = resolveCircleCollisions({ x: 0, z: 0, yaw: 0, speed: 10, lateralSpeed: 0 }, [obstacle]);
    expect(result.hit).toBe(true);
    expect(result.impactSpeed).toBeGreaterThan(0);
    expect(result.speed).toBeCloseTo(0);
    expect(Math.hypot(result.x - obstacle.x, result.z - 0.9 - obstacle.z)).toBeGreaterThanOrEqual(1.5 - 1e-8);
  });

  describe('different obstacle responses', () => {
    const obstacle = (type: ObstacleType) => ({
      type, x: 0, z: -2, y: 0, radius: OBSTACLE_RADIUS[type], yaw: 0, alongS: 30, lateral: 0,
    });

    it('breaks cones, cranes and crates with type-dependent speed loss and hides only the struck instance', () => {
      const speeds: number[] = [];
      for (const type of ['crane', 'cone', 'crate'] as const) {
        const first = obstacle(type);
        const second = { ...obstacle(type), x: 15 };
        const field = new ObstacleField([first, second]);
        const mesh = field.root.children[0] as THREE.InstancedMesh;
        const result = field.collide({ x: 0, z: 0, yaw: 0, speed: 10, lateralSpeed: 0 });
        expect(result.impacts[0]?.destroyed).toBe(true);
        expect(result.body.speed).toBeGreaterThan(0);
        expect(result.body.speed).toBeLessThan(10);
        speeds.push(result.body.speed);
        expect(field.active).toEqual([second]);
        const firstMatrix = new THREE.Matrix4();
        const secondMatrix = new THREE.Matrix4();
        mesh.getMatrixAt(0, firstMatrix);
        mesh.getMatrixAt(1, secondMatrix);
        expect(firstMatrix.elements[0]).toBe(0);
        expect(secondMatrix.elements[12]).toBe(15);
        expect(field.collide({ x: 0, z: 0, yaw: 0, speed: 10 }).impacts).toHaveLength(0);
      }
      expect(speeds[0]).toBeGreaterThan(speeds[1]!);
      expect(speeds[1]).toBeGreaterThan(speeds[2]!);
    });

    it('animates removed paper objects without restoring their collision',()=>{
      const field=new ObstacleField([obstacle('crate')]);
      const body={x:0,z:0,yaw:0,speed:10};
      field.collide(body);field.update(.3);
      const mesh=field.root.children[0] as THREE.InstancedMesh;
      const matrix=new THREE.Matrix4();mesh.getMatrixAt(0,matrix);
      expect(matrix.elements[5]).toBeGreaterThan(0);expect(matrix.elements[5]).toBeLessThan(1);
      expect(field.active).toHaveLength(0);expect(field.collide(body).impacts).toHaveLength(0);
      field.update(1);mesh.getMatrixAt(0,matrix);expect(matrix.elements[5]).toBeCloseTo(.06);
    });
    it('keeps tires intact and only breaks crates above the impact threshold', () => {
      for (const [type, speed] of [['tireStack', 20], ['crate', 3]] as const) {
        const field = new ObstacleField([obstacle(type)]);
        const result = field.collide({ x: 0, z: 0, yaw: 0, speed });
        expect(result.impacts[0]?.destroyed).toBe(false);
        expect(result.body.speed).toBeCloseTo(0);
        expect(field.active).toHaveLength(1);
      }
    });

    it('does not destroy objects when moving away and preserves tangential speed on glancing impacts', () => {
      const field = new ObstacleField([{ ...obstacle('cone'), x: 1.2, z: -0.9 }]);
      const movingAway = field.collide({ x: 0, z: 0, yaw: 0, speed: 10, lateralSpeed: -3 });
      expect(movingAway.impacts[0]?.destroyed).toBe(false);
      expect(field.active).toHaveLength(1);
      const hit = field.collide({ x: 0, z: 0, yaw: 0, speed: 10, lateralSpeed: 3 });
      expect(hit.impacts[0]?.destroyed).toBe(true);
      expect(hit.body.speed).toBeCloseTo(10);
      expect(hit.body.lateralSpeed).toBeLessThan(3);
    });
  });

  it('preserves motion without a collision and handles coincident centers', () => {
    const body = { x: 0, z: 0, yaw: 0, speed: 8, lateralSpeed: 2 };
    expect(resolveCircleCollisions(body, []).speed).toBeCloseTo(8);
    const result = resolveCircleCollisions(body, [{ x: 0, z: -0.9, radius: 0.6 }]);
    expect(result.hit).toBe(true);
    expect(Number.isFinite(result.x)).toBe(true);
    expect(Math.hypot(result.x, result.z - 0.9 + 0.9)).toBeGreaterThanOrEqual(1.5 - 1e-8);
  });

  it('separates both car circles when an obstacle begins between them', () => {
    const result = resolveCircleCollisions({ x: 0, z: 0, yaw: 0, speed: 0 }, [
      { x: 0, z: 0, radius: 0.6 },
    ]);
    expect(result.hit).toBe(true);
    for (const zOffset of [-0.9, 0.9]) {
      expect(Math.hypot(result.x, result.z + zOffset)).toBeGreaterThanOrEqual(1.5 - 1e-6);
    }
  });
});
