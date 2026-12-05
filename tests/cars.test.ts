import { describe, expect, it } from 'vitest';
import { CARS, CRANE_CRUISER, isCarUnlocked, ORIGAMI_BOLT } from '../src/vehicle/carData';
import { createCarModel } from '../src/vehicle/CarModel';
import * as THREE from 'three';
import { disposeScene } from '../src/world/disposeScene';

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
  it('builds curved paper panels and detailed wheels within a bounded mesh budget', () => {
    for (const spec of CARS) {
      const model = createCarModel(spec);
      try {
        const body = model.root.getObjectByName('body') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
        const cabin = model.root.getObjectByName('cabin') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
        expect(body.material.flatShading).toBe(false);
        expect(cabin.material.flatShading).toBe(false);
        expect(body.geometry.getAttribute('position').count).toBeGreaterThan(600);
        expect(body.geometry.getAttribute('uv').count).toBe(body.geometry.getAttribute('position').count);
        for (const name of ['roof-panel', 'hood-livery', 'rear-livery', 'front-intake',
          'rear-diffuser', 'window-pillar', 'headlight-lens', 'tail-lens', 'wheel-arch']) {
          expect(model.root.getObjectByName(name)).toBeTruthy();
        }
        expect((model.root.getObjectByName('headlight-lens') as THREE.Mesh).material)
          .toBe(model.headlightMaterial);
        for (const wheel of model.wheels) {
          expect(wheel.geometry).toBeInstanceOf(THREE.LatheGeometry);
          expect((wheel.geometry as THREE.LatheGeometry).parameters.segments).toBeGreaterThanOrEqual(32);
          expect(wheel.getObjectByName('spoked-rim')).toBeTruthy();
          expect(wheel.getObjectByName('brake-disc')).toBeTruthy();
        }
        let triangles = 0;
        model.root.traverse(object => {
          if (!(object instanceof THREE.Mesh)) return;
          const geometry = object.geometry as THREE.BufferGeometry;
          const positions = geometry.getAttribute('position');
          const normals = geometry.getAttribute('normal');
          expect(normals.count).toBe(positions.count);
          expect(Array.from(positions.array).every(Number.isFinite)).toBe(true);
          expect(Array.from(normals.array).every(Number.isFinite)).toBe(true);
          triangles += (geometry.index?.count ?? positions.count) / 3;
        });
        expect(triangles).toBeLessThan(20000);
      } finally {
        disposeScene(model.root);
      }
    }
  });
  it('uses deliberate origami crease normals and physical paper flaps without degrading wheels', () => {
    for (const spec of CARS) {
      const model = createCarModel(spec);
      try {
        const body = model.root.getObjectByName('body') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
        expect(body.material.vertexColors).toBe(true);
        expect(body.material.bumpMap).toBe(body.material.map);
        expect(body.material.roughness).toBeGreaterThanOrEqual(0.95);
        const positions = body.geometry.getAttribute('position');
        const normals = body.geometry.getAttribute('normal');
        const tones = body.geometry.getAttribute('color');
        expect(tones.count).toBe(positions.count);
        expect(new Set(Array.from(tones.array)).size).toBeGreaterThan(3);
        const shared = new Map<string, THREE.Vector3>();
        let creaseCount = 0;
        for (let i = 0; i < positions.count; i++) {
          const key = [positions.getX(i), positions.getY(i), positions.getZ(i)].join(',');
          const normal = new THREE.Vector3().fromBufferAttribute(normals, i);
          const prior = shared.get(key);
          if (prior && prior.dot(normal) < 0.96) creaseCount++;
          else if (!prior) shared.set(key, normal);
        }
        expect(creaseCount).toBeGreaterThan(10);
        for (const name of ['hood-origami-fold', 'rear-origami-fold']) {
          const folds = model.root.children.filter(object => object.name === name) as THREE.Mesh<THREE.BufferGeometry>[];
          expect(folds).toHaveLength(2);
          for (const fold of folds) {
            expect(fold.geometry.getAttribute('color').count).toBe(fold.geometry.getAttribute('position').count);
            expect(new Set(Array.from(fold.geometry.getAttribute('color').array)).size).toBe(2);
          }
        }
        expect(model.root.children.filter(object => object.name === 'exposed-paper-edge')).toHaveLength(4);
        expect(model.root.getObjectByName('wing-paper-core')).toBeTruthy();
        for (const wheel of model.wheels) {
          expect((wheel.geometry as THREE.LatheGeometry).parameters.segments).toBe(40);
        }
      } finally {
        disposeScene(model.root);
      }
    }
  });
});
