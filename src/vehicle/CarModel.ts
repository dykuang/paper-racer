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
  return new THREE.MeshStandardMaterial({ color, roughness: 0.86, flatShading: false });
}

type Section = [z: number, width: number, bottom: number, top: number];
type RingPoint = [x: number, y: number];

// Rounded paper shoulders, with a broad, flat central hood and roof.
// Longitudinal stations control the silhouette; normals are shared before UV splitting.
const BODY_RING: RingPoint[] = [
  [-0.74, 0], [0.74, 0], [0.94, 0.13], [1, 0.36],
  [0.99, 0.65], [0.89, 0.88], [0.70, 1], [-0.70, 1],
  [-0.89, 0.88], [-0.99, 0.65], [-1, 0.36], [-0.94, 0.13],
];
const CABIN_RING: RingPoint[] = [
  [-0.92, 0], [0.92, 0], [1, 0.10], [0.96, 0.34],
  [0.89, 0.66], [0.78, 0.92], [0.66, 1], [-0.66, 1],
  [-0.78, 0.92], [-0.89, 0.66], [-0.96, 0.34], [-1, 0.10],
];

function meshFor(geometry: THREE.BufferGeometry, surface: THREE.Material): THREE.Mesh {
  const kind = surface.userData.paperKind as PaperKind | undefined;
  if (kind) geometry = paperFoldUV(geometry, kind);
  const mesh = new THREE.Mesh(geometry, surface);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// Small rounded corners read as folded/card-cut parts instead of primitive blocks.
function box(
  parent: THREE.Object3D, size: [number, number, number], position: [number, number, number],
  surface: THREE.Material,
): THREE.Mesh {
  const [w, h, d] = size;
  const bevel = Math.min(w, h, d) * 0.16;
  const shape = new THREE.Shape();
  const x = w / 2 - bevel, y = h / 2 - bevel;
  shape.moveTo(-x, -y);
  shape.lineTo(x, -y);
  shape.lineTo(x, y);
  shape.lineTo(-x, y);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: d - 2 * bevel, bevelEnabled: true, bevelSize: bevel,
    bevelThickness: bevel, bevelSegments: 2, steps: 1,
  });
  geometry.translate(0, 0, -d / 2 + bevel);
  const mesh = meshFor(geometry, surface);
  mesh.position.set(...position);
  parent.add(mesh);
  return mesh;
}

function ringVertex(section: Section, point: RingPoint): [number, number, number] {
  const [z, width, bottom, top] = section;
  return [point[0] * width / 2, bottom + point[1] * (top - bottom), z];
}

function foldedShell(sections: Section[], surface: THREE.Material, ring = BODY_RING): THREE.Mesh {
  const vertices: number[] = [];
  for (const section of sections) for (const point of ring) vertices.push(...ringVertex(section, point));
  const n = ring.length;
  const indices: number[] = [];
  for (let i = 1; i < n - 1; i++) indices.push(0, i + 1, i);
  for (let i = 0; i < sections.length - 1; i++) {
    const a = i * n, b = a + n;
    for (let side = 0; side < n; side++) {
      const next = (side + 1) % n;
      indices.push(a + side, b + next, b + side, a + side, a + next, b + next);
    }
  }
  const end = (sections.length - 1) * n;
  for (let i = 1; i < n - 1; i++) indices.push(end, end + i, end + i + 1);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return meshFor(geometry, surface);
}

function sectionAt(sections: Section[], z: number): Section {
  const first = sections[0]!, last = sections[sections.length - 1]!;
  if (z <= first[0]) return first;
  if (z >= last[0]) return last;
  for (let i = 1; i < sections.length; i++) {
    const b = sections[i]!, a = sections[i - 1]!;
    if (z <= b[0]) {
      const t = (z - a[0]) / (b[0] - a[0]);
      return [z, THREE.MathUtils.lerp(a[1], b[1], t),
        THREE.MathUtils.lerp(a[2], b[2], t), THREE.MathUtils.lerp(a[3], b[3], t)];
    }
  }
  return last;
}

// Flush livery follows the actual hood/roof, even where the cross-section changes.
function ribbon(parent: THREE.Object3D, sections: Section[], from: number, to: number,
  halfWidth: number, surface: THREE.Material, offset = 0, sweep = 0): THREE.Mesh {
  const zs = [from, ...sections.map(s => s[0]).filter(z => z > from && z < to), to];
  const vertices: number[] = [], indices: number[] = [];
  for (const z of zs) {
    const section = sectionAt(sections, z);
    const center = offset + sweep * (z - from) / Math.max(0.001, to - from);
    vertices.push(center - halfWidth, section[3] + 0.004, z,
      center + halfWidth, section[3] + 0.004, z);
  }
  for (let i = 0; i < zs.length - 1; i++) {
    const a = i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = meshFor(geo, surface);
  mesh.castShadow = false;
  parent.add(mesh);
  return mesh;
}

// Explicit paper panel creases, rather than outlining every triangulated edge.
function crease(parent: THREE.Object3D, sections: Section[], side: number, color: number): void {
  const vertices = sections.map(s => {
    const [x, y, z] = ringVertex(s, BODY_RING[side]!);
    return new THREE.Vector3(x * 1.004, y + 0.003, z);
  });
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(vertices),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.42 }));
  line.name = 'paper-crease';
  parent.add(line);
}

function windowPillar(parent: THREE.Object3D, sections: Section[], z: number, side: number,
  surface: THREE.Material): void {
  const ringIndices = side > 0 ? [2, 3, 4, 5, 6] : [7, 8, 9, 10, 11];
  const vertices: number[] = [], indices: number[] = [];
  for (const at of [z - 0.034, z + 0.034]) {
    const section = sectionAt(sections, at);
    for (const i of ringIndices) {
      const [x, y, depth] = ringVertex(section, CABIN_RING[i]!);
      vertices.push(x + side * 0.006, y + 0.004, depth);
    }
  }
  const n = ringIndices.length;
  for (let i = 0; i < n - 1; i++) {
    indices.push(i, n + i + 1, n + i, i, i + 1, n + i + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = meshFor(geometry, surface);
  mesh.name = 'window-pillar';
  mesh.castShadow = false;
  parent.add(mesh);
}

// Curved wheel-arch paper flares: enough clearance for the steering pivots.
function wheelArch(parent: THREE.Object3D, x: number, z: number, side: number,
  surface: THREE.Material): void {
  const vertices: number[] = [], indices: number[] = [];
  const segments = 18;
  for (let i = 0; i <= segments; i++) {
    const theta = i * Math.PI / segments;
    const y = 0.38 + Math.sin(theta) * 0.425;
    const depth = z + Math.cos(theta) * 0.425;
    vertices.push(x - side * 0.14, y, depth, x + side * 0.12, y, depth);
    if (i < segments) {
      const a = i * 2;
      if (side > 0) indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      else indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = meshFor(geo, surface);
  mesh.name = 'wheel-arch';
  parent.add(mesh);
}

function rimGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 0.19, 0, Math.PI * 2, false);
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5;
    const hole = new THREE.Path();
    hole.moveTo(0.088 * Math.cos(a - 0.32), 0.088 * Math.sin(a - 0.32));
    hole.lineTo(0.088 * Math.cos(a + 0.32), 0.088 * Math.sin(a + 0.32));
    hole.lineTo(0.158 * Math.cos(a + 0.43), 0.158 * Math.sin(a + 0.43));
    hole.lineTo(0.158 * Math.cos(a - 0.43), 0.158 * Math.sin(a - 0.43));
    hole.closePath();
    shape.holes.push(hole);
  }
  return new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: true,
    bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 1, curveSegments: 16 });
}

export function carFootprint(spec: CarSpec): { width: number; length: number } {
  const profile = PROFILES[spec.id] ?? PROFILES['paper-dart']!;
  return { width: profile.width + 0.4, length: profile.length };
}

export function createCarModel(spec: CarSpec): CarModel {
  const profile = PROFILES[spec.id] ?? PROFILES['paper-dart']!;
  const { width, length, height, cabinWidth, cabinHeight, cabinLength, cabinZ, wingHeight } = profile;
  const root = new THREE.Group();
  const paint = createPaperMaterial(spec.id === 'kraft-kart' ? 'kraft' : 'cardstock', spec.bodyColor, { flatShading: false });
  const accent = createPaperMaterial('cardstock', spec.accentColor, { flatShading: false });
  const dark = createPaperMaterial('cutEdge', 0x343b3c, { flatShading: false });
  const glass = createPaperMaterial('cardstock', 0x58777f, { roughness: 0.64, flatShading: false });
  const light = material(0xffedc4);
  const tailLight = material(0xd96852);
  const bottom = 0.38;
  const top = bottom + height;
  const front = -length / 2;
  const rear = length / 2;

  // Each model gets its own nose/shoulder profile in addition to the original dimensions.
  const nose = spec.id === 'origami-bolt' ? 0.69 : spec.id === 'kraft-kart' ? 0.80 :
    spec.id === 'crane-cruiser' ? 0.85 : 0.72;
  const hood = spec.id === 'origami-bolt' ? 0.84 : spec.id === 'kraft-kart' ? 0.90 : 0.94;
  const stations: Section[] = [
    [front, width * nose, bottom + 0.035, bottom + height * 0.55],
    [front + 0.08, width * (nose + 0.04), bottom, bottom + height * 0.65],
    [front + 0.22, width * 0.88, bottom, bottom + height * 0.78],
    [front + 0.42, width * 0.96, bottom, bottom + height * hood],
    [front + 0.72, width, bottom, top],
    [front + length * 0.32, width * 0.99, bottom, top],
    [0, width * 0.98, bottom, top],
    [rear - length * 0.30, width, bottom, top],
    [rear - 0.48, width, bottom, bottom + height * 0.98],
    [rear - 0.20, width * 0.96, bottom, bottom + height * 0.88],
    [rear - 0.06, width * 0.89, bottom, bottom + height * 0.75],
    [rear, width * 0.85, bottom + 0.025, bottom + height * 0.72],
  ];
  const body = foldedShell(stations, paint);
  body.name = 'body';
  root.add(body);
  crease(root, stations, 5, spec.accentColor);
  crease(root, stations, 8, spec.accentColor);

  const cabinFront = cabinZ - cabinLength / 2;
  const cabinRear = cabinZ + cabinLength / 2;
  const cabinTop = top + cabinHeight;
  const cabinStations: Section[] = [
    [cabinFront, cabinWidth, top - 0.03, top + 0.04],
    [cabinFront + cabinLength * 0.12, cabinWidth * 0.98, top - 0.03, top + cabinHeight * 0.38],
    [cabinFront + cabinLength * 0.25, cabinWidth * 0.91, top - 0.03, cabinTop - 0.035],
    [cabinFront + cabinLength * 0.32, cabinWidth * 0.88, top - 0.03, cabinTop],
    [cabinRear - cabinLength * 0.28, cabinWidth * 0.89, top - 0.03, cabinTop],
    [cabinRear - cabinLength * 0.20, cabinWidth * 0.94, top - 0.03, cabinTop - 0.055],
    [cabinRear - cabinLength * 0.08, cabinWidth, top - 0.03, top + cabinHeight * 0.30],
    [cabinRear, cabinWidth, top - 0.03, top + 0.04],
  ];
  const cabin = foldedShell(cabinStations, glass, CABIN_RING);
  cabin.name = 'cabin';
  root.add(cabin);
  ribbon(root, cabinStations, cabinFront + cabinLength * 0.25, cabinRear - cabinLength * 0.20,
    cabinWidth * 0.285, paint).name = 'roof-panel';
  for (const side of [-1, 1]) windowPillar(root, cabinStations, cabinZ + 0.10, side, paint);

  ribbon(root, stations, front + 0.10, cabinFront - 0.025, 0.085, accent).name = 'hood-livery';
  ribbon(root, stations, cabinRear + 0.025, rear - 0.035, 0.085, accent).name = 'rear-livery';
  box(root, [width * (nose + 0.05), 0.085, 0.21], [0, bottom + 0.015, front + 0.04], accent).name = 'front-splitter';
  box(root, [width * 0.34, 0.085, 0.06], [0, bottom + height * 0.19, front + 0.004], dark).name = 'front-intake';
  box(root, [width * 0.70, 0.10, 0.12], [0, bottom + 0.035, rear - 0.025], dark).name = 'rear-diffuser';
  for (const side of [-1, 1]) {
    const headX = side * width * nose * 0.29;
    const headY = bottom + height * 0.36;
    box(root, [width * 0.23, 0.105, 0.095], [headX, headY, front + 0.012], dark).name = 'headlight-housing';
    box(root, [width * 0.19, 0.065, 0.035], [headX, headY + 0.006, front - 0.045], light).name = 'headlight-lens';
    box(root, [width * 0.26, 0.11, 0.07], [side * width * 0.25, bottom + height * 0.51, rear + 0.005], dark);
    box(root, [width * 0.22, 0.065, 0.035], [side * width * 0.25, bottom + height * 0.52, rear + 0.049], tailLight).name = 'tail-lens';
    box(root, [0.075, 0.075, 0.13], [side * cabinWidth * 0.51, top + 0.19, cabinFront + 0.36], dark);
    box(root, [0.19, 0.095, 0.20], [side * cabinWidth * 0.60, top + 0.22, cabinFront + 0.36], paint).name = 'mirror';
    box(root, [0.13, 0.065, 0.025], [side * cabinWidth * 0.60, top + 0.22, cabinFront + 0.47], glass);
    box(root, [0.085, 0.095, length * 0.33], [side * width * 0.48, bottom + 0.055, 0], accent).name = 'side-skirt';
    box(root, [0.08, wingHeight - top + 0.05, 0.12],
      [side * width * 0.32, (wingHeight + top) / 2, rear - 0.25], dark);
    for (const z of [-1.22, 1.22]) wheelArch(root, side * (width / 2 + 0.06), z, side, paint);
  }
  box(root, [width * 1.08, 0.085, 0.36], [0, wingHeight, rear - 0.25], accent).name = 'rear-wing';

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
      ribbon(root, stations, front + 0.26, Math.min(cabinFront - 0.04, front + 0.94),
        0.028, accent, side * 0.20, side * 0.14).name = 'dart-stripe';
    }
  }

  // Rounded shoulder, sidewalls and two shallow circumferential tread grooves.
  const tireProfile = [
    [0, -0.115], [0.21, -0.127], [0.27, -0.130], [0.31, -0.118],
    [0.332, -0.092], [0.34, -0.060], [0.34, -0.038], [0.333, -0.031],
    [0.333, -0.022], [0.34, -0.015], [0.34, 0.015], [0.333, 0.022],
    [0.333, 0.031], [0.34, 0.038], [0.34, 0.060], [0.332, 0.092],
    [0.31, 0.118], [0.27, 0.130], [0.21, 0.127], [0, 0.115],
  ].map(([r, y]) => new THREE.Vector2(r!, y!));
  const wheelGeometry = new THREE.LatheGeometry(tireProfile, 40);
  wheelGeometry.rotateZ(Math.PI / 2);
  const rim = rimGeometry();
  const diskGeometry = new THREE.CylinderGeometry(0.175, 0.175, 0.023, 32);
  const capGeometry = new THREE.CylinderGeometry(0.068, 0.068, 0.025, 24);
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
      const disk = new THREE.Mesh(diskGeometry, dark);
      // Cylinder UVs already exist; the same paper material can be shared safely.
      disk.rotation.z = Math.PI / 2;
      disk.position.x = side * 0.121;
      disk.name = 'brake-disc';
      wheel.add(disk);
      const hub = new THREE.Mesh(rim, hubMaterial);
      hub.rotation.y = side * Math.PI / 2;
      hub.position.x = side * 0.134;
      hub.name = 'spoked-rim';
      wheel.add(hub);
      const cap = new THREE.Mesh(capGeometry, hubMaterial);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = side * 0.166;
      cap.name = 'hub-cap';
      wheel.add(cap);
      steeringPivot.add(wheel);
      root.add(steeringPivot);
      wheels.push(wheel);
      if (z < 0) frontWheels.push(steeringPivot);
    }
  }
  return { root, wheels, frontWheels, headlightMaterial: light };
}
