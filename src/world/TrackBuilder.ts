import * as THREE from 'three';
import type { TrackDef } from './TrackData';
import { CAMPUS_TRACK_ID, CAMPUS_ROADS, CAMPUS_JUNCTIONS } from './CampusRoutes';
import { createPaperMaterial, paperGroundUV, PAPER_PRESETS } from './PaperMaterial';

export type TrackSample = {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  distance: number;
};

export type TrackProjection = {
  index: number;
  alongT: number;
  alongS: number;
  lateralOffset: number;
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
};

export type BuiltTrack = {
  def: TrackDef;
  samples: TrackSample[];
  length: number;
  project: (position: THREE.Vector3, lastIndex?: number) => TrackProjection;
};

export function buildTrack(def: TrackDef, segments = 1000): BuiltTrack {
  const curve = new THREE.CatmullRomCurve3(
    def.points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    def.closed,
    'catmullrom',
    0.5,
  );
  if (def.id === CAMPUS_TRACK_ID) { curve.arcLengthDivisions = Math.max(2000, def.points.length * 24); curve.updateArcLengths(); }
  const samples: TrackSample[] = [];
  let distance = 0;
  let previous: THREE.Vector3 | undefined;

  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const position = curve.getPointAt(t);
    const bump = (center: number): number => 4 * Math.exp(-(((t - center) / 0.018) ** 2));
    position.y = def.kind === 'race' && def.id !== CAMPUS_TRACK_ID ? 5 * (1 - Math.cos(t * Math.PI * 4)) +
      2 * (1 - Math.cos(t * Math.PI * 10)) + bump(0.31) + bump(0.68) : 0;
    const tangent = curve.getTangentAt(t).setY(0).normalize();
    const right = tangent.clone().cross(new THREE.Vector3(0, 1, 0)).normalize();
    if (previous) distance += position.distanceTo(previous);
    samples.push({ position, tangent, right, distance });
    previous = position;
  }

  for (let i = 0; i <= segments; i += 1) {
    const before = samples[i === 0 ? (def.closed ? segments - 1 : 0) : i - 1]!;
    const after = samples[i === segments ? (def.closed ? 1 : segments) : i + 1]!;
    samples[i]!.tangent.copy(after.position).sub(before.position).normalize();
  }

  const project = (position: THREE.Vector3, lastIndex?: number): TrackProjection => {
    const start = lastIndex === undefined ? 0 : lastIndex - 25;
    const end = lastIndex === undefined ? samples.length : lastIndex + 26;
    let bestIndex = 0;
    let bestDistanceSq = Number.POSITIVE_INFINITY;
    for (let i = start; i < end; i += 1) {
      if (!def.closed && (i < 0 || i >= samples.length)) continue;
      const index = def.closed ? ((i % segments) + segments) % segments : i;
      const sample = samples[index]!;
      const dx = position.x - sample.position.x;
      const dz = position.z - sample.position.z;
      const distanceSq = dx * dx + dz * dz;
      if (distanceSq < bestDistanceSq) {
        bestDistanceSq = distanceSq;
        bestIndex = index;
      }
    }

    let segmentStart = Math.max(0, bestIndex - 1);
    if (def.closed && bestIndex === 0) segmentStart = segments - 1;
    let fraction = 0;
    let segmentDistance = Number.POSITIVE_INFINITY;
    for (const index of [segmentStart, bestIndex]) {
      if (index >= segments) continue;
      const a = samples[index]!;
      const b = samples[index + 1]!;
      const sx = b.position.x - a.position.x;
      const sz = b.position.z - a.position.z;
      const t = THREE.MathUtils.clamp(((position.x - a.position.x) * sx +
        (position.z - a.position.z) * sz) / (sx * sx + sz * sz), 0, 1);
      const dx = position.x - (a.position.x + sx * t);
      const dz = position.z - (a.position.z + sz * t);
      const distanceSq = dx * dx + dz * dz;
      if (distanceSq < segmentDistance) {
        segmentDistance = distanceSq;
        segmentStart = index;
        fraction = t;
      }
    }
    const a = samples[segmentStart]!;
    const b = samples[segmentStart + 1]!;
    const projectedPosition = a.position.clone().lerp(b.position, fraction);
    const right = a.right.clone().lerp(b.right, fraction).normalize();
    const tangent = a.tangent.clone().lerp(b.tangent, fraction).normalize();
    const dx = position.x - projectedPosition.x;
    const dz = position.z - projectedPosition.z;
    const alongT = (segmentStart + fraction) / segments;
    const alongS = THREE.MathUtils.lerp(a.distance, b.distance, fraction);
    return {
      index: bestIndex,
      alongT: def.closed && alongT >= 1 - 1e-12 ? 0 : alongT,
      alongS: def.closed && alongT >= 1 - 1e-12 ? 0 : alongS,
      lateralOffset: dx * right.x + dz * right.z,
      position: projectedPosition,
      tangent,
      right,
    };
  };

  return { def, samples, length: distance, project };
}

/** Exact accepted progress on the current surface, including moving folds. */
export function recoveryProjection(track: BuiltTrack, alongT: number): TrackProjection {
  const n=track.samples.length-1, scaled=THREE.MathUtils.clamp(alongT,0,1)*n;
  const i=Math.min(n-1,Math.floor(scaled)), t=scaled-i;
  const a=track.samples[i]!,b=track.samples[i+1]!;
  return {index:Math.round(scaled),alongT:scaled/n,alongS:THREE.MathUtils.lerp(a.distance,b.distance,t),
    position:a.position.clone().lerp(b.position,t),tangent:a.tangent.clone().lerp(b.tangent,t).normalize(),
    right:a.right.clone().lerp(b.right,t).normalize(),lateralOffset:0};
}

export function trackSurface(projection: TrackProjection, halfWidth: number, vx: number, vz: number): {
  height: number; speed: number;
} {
  const offset = projection.lateralOffset;
  const bank = THREE.MathUtils.clamp((Math.abs(offset) - halfWidth) / 12, 0, 1);
  const { tangent, right, position } = projection;
  const horizontal = tangent.x * tangent.x + tangent.z * tangent.z;
  const alongSpeed = (vx * tangent.x + vz * tangent.z) / horizontal;
  const bankSpeed = bank > 0 && bank < 1
    ? Math.sign(offset) * (vx * right.x + vz * right.z) / 12 : 0;
  return {
    height: position.y * (1 - bank),
    speed: tangent.y * alongSpeed * (1 - bank) - position.y * bankSpeed,
  };
}

export function createTrackMeshes(track: BuiltTrack, wet = false): THREE.Group {
  const group = new THREE.Group();
  const { samples, def } = track;
  const positions: number[] = [];
  const indices: number[] = [];
  const edgePositions: number[] = [];
  const bankPositions: number[] = [];
  const bankIndices: number[] = [];
  const halfWidth = def.width / 2;
  if (def.id === CAMPUS_TRACK_ID) group.add(createCampusRoadNetwork(def.width));

  for (let i = 0; i < samples.length; i += 1) {
    const sample = samples[i]!;
    const leftX = sample.position.x - sample.right.x * halfWidth;
    const leftZ = sample.position.z - sample.right.z * halfWidth;
    const rightX = sample.position.x + sample.right.x * halfWidth;
    const rightZ = sample.position.z + sample.right.z * halfWidth;
    const y = sample.position.y;
    positions.push(leftX, y + 0.025, leftZ, rightX, y + 0.025, rightZ);
    edgePositions.push(
      leftX - sample.right.x * 0.4, y + 0.03, leftZ - sample.right.z * 0.4,
      leftX, y + 0.03, leftZ,
      rightX, y + 0.03, rightZ,
      rightX + sample.right.x * 0.4, y + 0.03, rightZ + sample.right.z * 0.4,
    );
    for (const offset of [-halfWidth - 12, -halfWidth, halfWidth, halfWidth + 12]) {
      bankPositions.push(sample.position.x + sample.right.x * offset,
        Math.abs(offset) > halfWidth ? -0.02 : y,
        sample.position.z + sample.right.z * offset);
    }
    if (i > 0) {
      const a = (i - 1) * 2;
      const b = i * 2;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
      for (const lane of [0, 2]) {
        const left = (i - 1) * 4 + lane;
        const right = i * 4 + lane;
        bankIndices.push(left, left + 1, right, left + 1, right + 1, right);
      }
    }
  }

  const roadGeometry = new THREE.BufferGeometry();
  roadGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  paperGroundUV(roadGeometry, 'road');
  roadGeometry.setIndex(indices);
  roadGeometry.computeVertexNormals();
  const road = new THREE.Mesh(
    roadGeometry,
    createPaperMaterial('road', new THREE.Color(def.theme.road).multiplyScalar(wet ? 0.78 : 1), { roughness: wet ? 0.68 : 0.96 }),
  );
  road.name = 'paper-road';
  road.receiveShadow = true;
  group.add(road);
  const bankGeometry = new THREE.BufferGeometry();
  bankGeometry.setAttribute('position', new THREE.Float32BufferAttribute(bankPositions, 3));
  bankGeometry.setIndex(bankIndices);
  bankGeometry.computeVertexNormals();
  paperGroundUV(bankGeometry, 'landscape');
  const bank = new THREE.Mesh(bankGeometry, createPaperMaterial('landscape', def.theme.grass, { side: THREE.DoubleSide }));
  bank.name = 'paper-road-bank';
  bank.receiveShadow = true;
  group.add(bank);
  // At-grade campus junctions share the ground; overlapping shoulders would cover the active road.

  const shoulderGeometry = new THREE.BufferGeometry();
  const shoulderIndices: number[] = [];
  const shoulderPositions: number[] = [];
  for (let i = 0; i < samples.length; i += 1) {
    const p = edgePositions.slice(i * 12, i * 12 + 12);
    shoulderPositions.push(...p);
    if (i > 0) {
      const a = (i - 1) * 4;
      const b = i * 4;
      // Only the two outer strips are shoulders; lane 1 would cover the road ribbon itself.
      for (const lane of [0, 2]) {
        const left = a + lane;
        const right = b + lane;
        shoulderIndices.push(left, left + 1, right, left + 1, right + 1, right);
      }
    }
  }
  shoulderGeometry.setAttribute('position', new THREE.Float32BufferAttribute(shoulderPositions, 3));
  shoulderGeometry.setIndex(shoulderIndices);
  shoulderGeometry.computeVertexNormals();
  paperGroundUV(shoulderGeometry, 'cutEdge');
  const shoulder = new THREE.Mesh(
    shoulderGeometry,
    createPaperMaterial('cutEdge', 0xe7d9bb, { side: THREE.DoubleSide }),
  );
  shoulder.name = 'paper-road-shoulder';
  shoulder.receiveShadow = true;
  if (def.id === CAMPUS_TRACK_ID) {
    shoulder.geometry.dispose();
    (shoulder.material as THREE.Material).dispose();
  } else group.add(shoulder);

  const lineMaterial = new THREE.MeshStandardMaterial({ color: 0xf3eddf, roughness: 1 });
  const lineGeometry = new THREE.BoxGeometry(0.14, 0.035, 2.4);
  const dashCount = Math.floor(track.length / 7);
  for (let i = 0; i < dashCount; i += 1) {
    const sample = samples[Math.floor((i * 7 / track.length) * (samples.length - 1))]!;
    const dash = new THREE.Mesh(lineGeometry, lineMaterial);
    dash.userData.sampleIndex = Math.floor((i * 7 / track.length) * (samples.length - 1));
    dash.position.copy(sample.position).add(new THREE.Vector3(0, 0.06, 0));
    dash.rotation.order = 'YXZ';
    dash.rotation.y = Math.atan2(-sample.tangent.x, -sample.tangent.z);
    dash.rotation.x = Math.asin(sample.tangent.y);
    dash.receiveShadow = true;
    group.add(dash);
  }

  if (def.kind === 'race') for (const [start, name] of (def.closed ? [[samples[0]!, 'start-finish']] : [[samples[0]!, 'start'], [samples.at(-1)!, 'finish']]) as [TrackSample, string][]) {
    const startLine = new THREE.Mesh(
      new THREE.BoxGeometry(def.width, 0.04, 1.3),
      new THREE.MeshStandardMaterial({ color: 0x302f2c, roughness: 1 }),
    );
    startLine.position.copy(start.position).add(new THREE.Vector3(0, 0.055, 0));
    startLine.rotation.y = Math.atan2(-start.tangent.x, -start.tangent.z);
    startLine.name = name;
    startLine.receiveShadow = true;
    group.add(startLine);
    for (let i = 0; i < 8; i += 1) {
      const square = new THREE.Mesh(
        new THREE.BoxGeometry(def.width / 8, 0.045, 0.65),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0xf4efe4 : 0x2b2b2b }),
      );
      square.position.copy(start.position)
        .addScaledVector(start.right, (i - 3.5) * def.width / 8)
        .add(new THREE.Vector3(0, 0.08, 0));
      square.rotation.y = Math.atan2(-start.tangent.x, -start.tangent.z);
      square.receiveShadow = true;
      group.add(square);
    }
  }

  return group;
}

/** Update only elevations, preserving horizontal topology, UVs and checkpoint distances. */
export function refreshTrackMeshes(track: BuiltTrack, group: THREE.Group): void {
  for (const [name, stride, lift] of [['paper-road',2,.025],['paper-road-bank',4,0],['paper-road-shoulder',4,.03]] as const) {
    const mesh = group.getObjectByName(name) as THREE.Mesh | undefined;
    if (!mesh) continue;
    const position = mesh.geometry.getAttribute('position');
    for (let i=0;i<track.samples.length;i++) for(let lane=0;lane<stride;lane++) {
      if(name==='paper-road-bank' && (lane===0 || lane===3)) continue;
      position.setY(i*stride+lane,track.samples[i]!.position.y+lift);
    }
    position.needsUpdate=true;
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingSphere();
    mesh.geometry.computeBoundingBox();
  }
  for(const object of group.children) {
    const index = object.userData.sampleIndex as number | undefined;
    if(index===undefined) continue;
    const sample=track.samples[index]!;
    object.position.y=sample.position.y+.06;
    object.rotation.x=Math.asin(sample.tangent.y);
  }
}

export function createGround(color = 0xcdd8bd): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(2000, 2000);
  const uv = geometry.getAttribute('uv');
  const repeat = 2000 / PAPER_PRESETS.landscape.tileMeters;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * repeat, uv.getY(i) * repeat);
  const ground = new THREE.Mesh(geometry, createPaperMaterial('landscape', color));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.035;
  ground.receiveShadow = true;
  return ground;
}

/** The full campus network is visual context, not an alternate scoring route. */
export function createCampusRoadNetwork(width: number): THREE.Group {
  const group = new THREE.Group(); group.name='campus-road-network';
  const positions: number[] = [];
  const y = 0.012, r = width * 0.44;
  const triangle=(a:number[],b:number[],c:number[])=>positions.push(...a,...b,...c);
  for(const road of CAMPUS_ROADS) for(let i=1;i<road.length;i++){
    const a=road[i-1]!,b=road[i]!,dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
    const ox=-dz/len*r,oz=dx/len*r;
    const p=[a[0]+ox,y,a[1]+oz],q=[a[0]-ox,y,a[1]-oz],s=[b[0]+ox,y,b[1]+oz],t=[b[0]-ox,y,b[1]-oz];
    triangle(p,q,s); triangle(q,t,s);
  }
  for(const [x,z] of [...CAMPUS_JUNCTIONS,...CAMPUS_ROADS.flatMap(road=>road.slice(1,-1))]) for(let i=0;i<12;i++){
    const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
    triangle([x,y,z],[x+Math.cos(a)*r,y,z+Math.sin(a)*r],[x+Math.cos(b)*r,y,z+Math.sin(b)*r]);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.computeVertexNormals();paperGroundUV(geometry,'road');
  const mesh=new THREE.Mesh(geometry,createPaperMaterial('road',0xb4b4a9,{side:THREE.DoubleSide}));
  mesh.receiveShadow=true;group.add(mesh);return group;
}
