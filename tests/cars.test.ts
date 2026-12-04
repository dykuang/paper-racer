import { describe, expect, it } from 'vitest';
import { CARS, CRANE_CRUISER, isCarUnlocked, ORIGAMI_BOLT } from '../src/vehicle/carData';
import { createCarModel } from '../src/vehicle/CarModel';
import * as THREE from 'three';

describe('garage cars', () => {
  it('ships four distinct cars with different performance envelopes', () => {
    expect(CARS).toHaveLength(4);
    expect(new Set(CARS.map((car) => car.id)).size).toBe(4);
    expect(new Set(CARS.map((car) => car.topSpeed)).size).toBe(4);
    expect(new Set(CARS.map((car) => car.engineForce)).size).toBeGreaterThan(1);
  });

  it('unlocks the Crane Cruiser with a fast lap or five races', () => {
    expect(isCarUnlocked(ORIGAMI_BOLT, { bestLap: Number.POSITIVE_INFINITY, racesCompleted: 0 })).toBe(true);
    expect(isCarUnlocked(CRANE_CRUISER, { bestLap: 61, racesCompleted: 4 })).toBe(false);
    expect(isCarUnlocked(CRANE_CRUISER, { bestLap: 59.9, racesCompleted: 0 })).toBe(true);
    expect(isCarUnlocked(CRANE_CRUISER, { bestLap: 61, racesCompleted: 5 })).toBe(true);
  });

  it('builds distinct silhouettes and signature details while retaining animated wheels', () => {
    const models = CARS.map(createCarModel);
    const bodySizes = models.map(({ root }) => {
      const body = root.getObjectByName('body');
      expect(body).toBeInstanceOf(THREE.Mesh);
      const bounds = new THREE.Box3().setFromObject(body!);
      return bounds.getSize(new THREE.Vector3()).toArray().join(',');
    });
    expect(new Set(bodySizes).size).toBe(CARS.length);
    expect(models.map(({ root }) => [
      'dart-stripe', 'bolt-fin', 'kart-bumper', 'crane-fin',
    ].filter((name) => root.getObjectByName(name)))).toEqual([
      ['dart-stripe'], ['bolt-fin'], ['kart-bumper'], ['crane-fin'],
    ]);
    for (const { wheels, frontWheels } of models) {
      expect(wheels).toHaveLength(4);
      expect(frontWheels).toHaveLength(2);
      expect(wheels.every((wheel) => wheel.children.length >= 2)).toBe(true);
      expect(frontWheels.every((pivot) => wheels.some((wheel) => wheel.parent === pivot))).toBe(true);
    }
  });
});
