import * as THREE from 'three';
import type { CarSpec } from './carData';
import { createPaperMaterial, paperFoldUV, type PaperKind } from '../world/PaperMaterial';

export type CarModel = {
  root: THREE.Group;
  wheels: THREE.Mesh[];
  frontWheels: THREE.Group[];
  headlightMaterial: THREE.MeshStandardMaterial;
};

type Profile = {
  width: number;
  length: number;
  height: number;
  cabinWidth: number;
  cabinHeight: number;
  cabinLength: number;
  cabinZ: number;
  wingHeight: number;
};

const PROFILES: Record<string, Profile> = {
  'paper-dart': { width: 1.7, length: 3.8, height: 0.46, cabinWidth: 1.16, cabinHeight: 0.54, cabinLength: 1.55, cabinZ: 0.05, wingHeight: 1.10 },
  'origami-bolt': { width: 1.76, length: 4.15, height: 0.36, cabinWidth: 0.98, cabinHeight: 0.43, cabinLength: 1.38, cabinZ: 0.18, wingHeight: 1.25 },
  'kraft-kart': { width: 1.55, length: 3.25, height: 0.39, cabinWidth: 0.96, cabinHeight: 0.48, cabinLength: 1.15, cabinZ: 0.25, wingHeight: 0.94 },
  'crane-cruiser': { width: 1.88, length: 3.95, height: 0.60, cabinWidth: 1.32, cabinHeight: 0.58, cabinLength: 1.70, cabinZ: 0.12, wingHeight: 1.30 },
};

function material(color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.86, flatShading: true });
}

function outlined(geometry: THREE.BufferGeometry, surface: THREE.Material, edgeColor = 0x514b43): THREE.Mesh {
  const kind = surface.userData.paperKind as PaperKind | undefined;
  if (kind) geometry = paperFoldUV(geometry, kind);
  const mesh = new THREE.Mesh(geometry, surface);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.add(new THREE.LineSegments(
    new THREE.EdgesGeometry(geometry, 25),
    new THREE.LineBasicMaterial({ color: edgeColor }),
  ));
  return mesh;
}

function box(
  parent: THREE.Object3D, size: [number, number, number], position: [number, number, number],
  surface: THREE.Material,
): THREE.Mesh {
  const mesh = outlined(new THREE.BoxGeometry(...size), surface);
  mesh.position.set(...position);
  parent.add(mesh);
  return mesh;
}

// Each cross-section has a width and upper/lower height, producing folded, tapered panels.
function foldedShell(
  sections: Array<[number, number, number, number]>, surface: THREE.Material,
): THREE.Mesh {
  const vertices: number[] = [];
  for (const [z, width, bottom, top] of sections) {
    vertices.push(-width / 2, bottom, z, width / 2, bottom, z,
      width / 2, top, z, -width / 2, top, z);
  }
  const indices: number[] = [0, 2, 1, 0, 3, 2];
  for (let i = 0; i < sections.length - 1; i += 1) {
    const a = i * 4;
    const b = a + 4;
    for (let side = 0; side < 4; side += 1) {
      const next = (side + 1) % 4;
      indices.push(a + side, b + next, b + side, a + side, a + next, b + next);
    }
  }
  const end = (sections.length - 1) * 4;
  indices.push(end, end + 1, end + 2, end, end + 2, end + 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return outlined(geometry, surface);
}

export function carFootprint(spec: CarSpec): { width: number; length: number } {
  const profile = PROFILES[spec.id] ?? PROFILES['paper-dart']!;
  return { width: profile.width + 0.4, length: profile.length };
}

export function createCarModel(spec: CarSpec): CarModel {
  const profile = PROFILES[spec.id] ?? PROFILES['paper-dart']!;
  const { width, length, height, cabinWidth, cabinHeight, cabinLength, cabinZ, wingHeight } = profile;
  const root = new THREE.Group();
  const paint = createPaperMaterial(spec.id === 'kraft-kart' ? 'kraft' : 'cardstock', spec.bodyColor);
  const accent = createPaperMaterial('cardstock', spec.accentColor);
  const dark = createPaperMaterial('cutEdge', 0x343b3c);
  const glass = createPaperMaterial('cardstock', 0x718c91, { roughness: 0.78 });
  const light = material(0xffedc4);
  const tailLight = material(0xd96852);
  const bottom = 0.38;
  const top = bottom + height;
  const front = -length / 2;
  const rear = length / 2;

  const body = foldedShell([
    [front, width * 0.58, bottom, bottom + height * 0.38],
    [front + 0.45, width * 0.9, bottom, top * 0.97],
    [0, width, bottom, top],
    [rear - 0.25, width * 0.94, bottom, top * 0.94],
    [rear, width * 0.83, bottom, bottom + height * 0.62],
  ], paint);
  body.name = 'body';
  root.add(body);

  const cabinFront = cabinZ - cabinLength / 2;
  const cabinRear = cabinZ + cabinLength / 2;
  const cabin = foldedShell([
    [cabinFront, cabinWidth, top - 0.03, top + 0.04],
    [cabinFront + 0.38, cabinWidth * 0.82, top - 0.03, top + cabinHeight],
    [cabinRear - 0.30, cabinWidth * 0.82, top - 0.03, top + cabinHeight],
    [cabinRear, cabinWidth, top - 0.03, top + 0.04],
  ], glass);
  cabin.name = 'cabin';
  root.add(cabin);
  box(root, [cabinWidth * 0.72, 0.04, cabinLength * 0.42],
    [0, top + cabinHeight + 0.015, cabinZ + 0.04], paint);

  // Thin raised strips make the livery visible from the chase camera and the garage.
  box(root, [0.18, 0.025, Math.max(0.3, cabinFront - front - 0.4)],
    [0, top + 0.015, (front + 0.4 + cabinFront) / 2], accent);
  box(root, [width * 1.05, 0.09, 0.26], [0, bottom - 0.01, front + 0.1], accent);
  for (const side of [-1, 1]) {
    box(root, [0.33, 0.08, 0.15], [side * width * 0.27, bottom + height * 0.42, front + 0.18], light);
    box(root, [0.30, 0.09, 0.08], [side * width * 0.30, bottom + height * 0.55, rear + 0.015], tailLight);
    box(root, [0.08, 0.13, 0.22], [side * cabinWidth * 0.57, top + 0.18, cabinFront + 0.36], accent);
    box(root, [0.08, wingHeight - top + 0.05, 0.12],
      [side * width * 0.32, (wingHeight + top) / 2, rear - 0.25], dark);
  }
  box(root, [width * 1.08, 0.10, 0.36], [0, wingHeight, rear - 0.25], accent).name = 'rear-wing';

  if (spec.id === 'origami-bolt') {
    box(root, [0.09, 0.32, 1.0], [0, top + 0.17, rear - 0.75], accent).name = 'bolt-fin';
    for (const side of [-1, 1]) {
      box(root, [0.18, 0.12, 0.5], [side * width * 0.48, wingHeight + 0.05, rear - 0.25], dark);
    }
  } else if (spec.id === 'kraft-kart') {
    box(root, [width * 1.05, 0.16, 0.18], [0, bottom + 0.02, rear + 0.08], dark).name = 'kart-bumper';
    for (const side of [-1, 1]) {
      box(root, [0.20, 0.12, 1.2], [side * width * 0.53, bottom + 0.12, 0], accent);
    }
  } else if (spec.id === 'crane-cruiser') {
    for (const side of [-1, 1]) {
      const fin = box(root, [0.18, 0.35, 0.85], [side * width * 0.39, top + 0.13, rear - 0.55], paint);
      fin.rotation.z = side * -0.28;
      fin.name = 'crane-fin';
      box(root, [0.26, 0.16, 0.22], [side * width * 0.34, bottom + 0.08, rear + 0.10], dark);
    }
  } else {
    for (const side of [-1, 1]) {
      const stripe = box(root, [0.06, 0.025, 0.75], [side * 0.35, top + 0.02, front + 0.68], accent);
      stripe.rotation.y = side * -0.22;
      stripe.name = 'dart-stripe';
    }
  }

  const wheelGeometry = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 12);
  wheelGeometry.rotateZ(Math.PI / 2);
  const wheelMaterial = material(0x343330);
  const hubMaterial = material(0xc9c0ad);
  const wheels: THREE.Mesh[] = [];
  const frontWheels: THREE.Group[] = [];
  for (const z of [-1.22, 1.22]) {
    for (const side of [-1, 1]) {
      const steeringPivot = new THREE.Group();
      steeringPivot.position.set(side * (width / 2 + 0.06), 0.38, z);
      const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial);
      wheel.castShadow = true;
      wheel.receiveShadow = true;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.025, 10), hubMaterial);
      hub.rotation.z = Math.PI / 2;
      hub.position.x = side * 0.14;
      wheel.add(hub);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 8), accent);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = side * 0.16;
      wheel.add(cap);
      steeringPivot.add(wheel);
      root.add(steeringPivot);
      wheels.push(wheel);
      if (z < 0) frontWheels.push(steeringPivot);
    }
  }
  return { root, wheels, frontWheels, headlightMaterial: light };
}
