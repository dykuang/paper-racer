import * as THREE from 'three';
import type { BuiltTrack, TrackSample } from './TrackBuilder';
import type { TutorialStation } from './TutorialData';

function sampleAt(track: BuiltTrack, distance: number): TrackSample {
  for (const sample of track.samples) {
    if (sample.distance >= distance) return sample;
  }
  return track.samples[track.samples.length - 1]!;
}

function createBannerTexture(station: TutorialStation): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = '#f8f3e8';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = '#d3775c';
    context.lineWidth = 10;
    context.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
    context.fillStyle = '#d3775c';
    context.font = '600 30px system-ui, sans-serif';
    context.fillText(`STATION ${station.id} / 8`, 36, 66);
    context.fillStyle = '#2b2b2b';
    context.font = '700 46px system-ui, "Microsoft YaHei", sans-serif';
    context.fillText(station.title, 36, 136);
    context.fillStyle = '#706b62';
    context.font = '400 22px system-ui, "Microsoft YaHei", sans-serif';
    context.fillText(station.hint.slice(0, 24), 36, 190);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createGate(sample: TrackSample, offset: number, width: number): THREE.Group {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: 0xe2725b, roughness: 0.9, flatShading: true });
  const postGeometry = new THREE.BoxGeometry(0.28, 3.2, 0.28);
  const halfWidth = width / 2;
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(postGeometry, material);
    post.position.copy(sample.position)
      .addScaledVector(sample.right, offset + halfWidth * side);
    post.position.y = 1.6;
    group.add(post);
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(width, 0.27, 0.27), material);
  bar.position.copy(sample.position).addScaledVector(sample.right, offset);
  bar.position.y = 3.1;
  bar.rotation.y = Math.atan2(-sample.tangent.x, -sample.tangent.z);
  group.add(bar);
  return group;
}

function createParkingZone(track: BuiltTrack, station: TutorialStation): THREE.Mesh | undefined {
  if (station.parkingEnd === undefined || station.targetS === undefined) return undefined;
  const start = sampleAt(track, station.targetS);
  const end = sampleAt(track, station.parkingEnd);
  const halfWidth = 5;
  const geometry = new THREE.BufferGeometry();
  const positions: number[] = [];
  const indices: number[] = [];
  const steps = 24;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = start.position.x + (end.position.x - start.position.x) * t;
    const z = start.position.z + (end.position.z - start.position.z) * t;
    const right = start.right.clone().lerp(end.right, t).normalize();
    positions.push(x - right.x * halfWidth, 0.07, z - right.z * halfWidth);
    positions.push(x + right.x * halfWidth, 0.07, z + right.z * halfWidth);
    if (i > 0) {
      const a = (i - 1) * 2;
      const b = i * 2;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      color: 0x3f7c7a,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      roughness: 1,
    }),
  );
  mesh.position.y = 0.02;
  return mesh;
}

export function createTutorialProps(track: BuiltTrack, stations: readonly TutorialStation[]): THREE.Group {
  const group = new THREE.Group();
  const halfWidth = track.def.width / 2;

  for (const station of stations) {
    const bannerDistance = station.parkingEnd !== undefined && station.targetS !== undefined
      ? (station.targetS + station.parkingEnd) / 2
      : station.targetS ?? station.activateAt;
    const sample = sampleAt(track, bannerDistance);
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(6.4, 3.2),
      new THREE.MeshBasicMaterial({
        map: createBannerTexture(station),
        side: THREE.DoubleSide,
        transparent: false,
      }),
    );
    banner.position.copy(sample.position).addScaledVector(sample.right, halfWidth + 4.5);
    banner.position.y = 2.8;
    banner.rotation.y = Math.atan2(-sample.right.x, -sample.right.z);
    group.add(banner);

    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.30, 4.4, 0.30),
      new THREE.MeshStandardMaterial({ color: 0x6c6459, roughness: 1, flatShading: true }),
    );
    post.position.copy(banner.position).setY(2.2);
    group.add(post);

    for (const gate of station.gates ?? []) {
      group.add(createGate(sampleAt(track, gate.s), gate.offset, gate.width));
    }

    const parking = createParkingZone(track, station);
    if (parking) group.add(parking);
  }

  return group;
}
