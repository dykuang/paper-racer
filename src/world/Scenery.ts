import * as THREE from 'three';
import type { BuiltTrack } from './TrackBuilder';
import { inFoldZone } from './TrackData';
import { CAMPUS_ROADS, CAMPUS_TRACK_ID, campusRoadDistance } from './CampusRoutes';
import { createPaperMaterial, paperFoldUV } from './PaperMaterial';

import { createBiomeScenery } from './BiomeScenery';

const TREE_COUNT = 80;

export function createScenery(track: BuiltTrack): THREE.Group {
  const themed = createBiomeScenery(track);
  const group = themed ?? new THREE.Group();
  if (!themed) {
  const treeMaterial = createPaperMaterial('landscape', 0x8caa86);
  const trunkMaterial = createPaperMaterial('kraft', 0xb99b74);
  const treeGeometry = paperFoldUV(new THREE.ConeGeometry(2.8, 7, 5), 'landscape');
  const trunkGeometry = paperFoldUV(new THREE.CylinderGeometry(0.45, 0.65, 2, 5), 'kraft');
  const trunkInstances = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, TREE_COUNT * 2);
  const crownInstances = new THREE.InstancedMesh(treeGeometry, treeMaterial, TREE_COUNT * 2);
  const transform = new THREE.Object3D();
  let instance = 0;

  for (let i = 0; i < TREE_COUNT; i += 1) {
    const index = Math.floor((i * track.samples.length) / TREE_COUNT);
    const sample = track.samples[index]!;
    for (const side of [-1, 1]) {
      const offset = track.def.width / 2 + 12 + (i % 5) * 5;
      const x = sample.position.x + sample.right.x * offset * side;
      const z = sample.position.z + sample.right.z * offset * side;
      if (track.def.id === CAMPUS_TRACK_ID && CAMPUS_ROADS.some(road => campusRoadDistance(x,z,road) < track.def.width/2+5)) continue;
      const scale = 0.78 + (i % 4) * 0.12;
      transform.position.set(x, 1, z);
      transform.rotation.set(0, i * 0.37, 0);
      transform.scale.setScalar(scale);
      transform.updateMatrix();
      trunkInstances.setMatrixAt(instance, transform.matrix);
      transform.position.y = 5 * scale;
      transform.updateMatrix();
      crownInstances.setMatrixAt(instance, transform.matrix);
      instance += 1;
    }
  }

  trunkInstances.count = crownInstances.count = instance;
  trunkInstances.instanceMatrix.needsUpdate = true;
  crownInstances.instanceMatrix.needsUpdate = true;
  trunkInstances.computeBoundingSphere();
  crownInstances.computeBoundingSphere();
  trunkInstances.castShadow = true;
  crownInstances.castShadow = true;
  group.add(trunkInstances, crownInstances);
  }

  const flagMaterial = createPaperMaterial('cardstock', track.def.theme.accent, { side: THREE.DoubleSide });
  const flagGeometry = paperFoldUV(new THREE.PlaneGeometry(1.6, 1), 'cardstock');
  for (let i = 0; i < 16; i += 1) {
    const index=Math.floor(((i + 0.5) * track.samples.length) / 16);
    if(inFoldZone(track.def,index/(track.samples.length-1),.006))continue;
    const sample = track.samples[index]!;
    const flag = new THREE.Mesh(flagGeometry, flagMaterial);
    flag.position.copy(sample.position).addScaledVector(sample.right, track.def.width / 2 + 3);
    flag.position.y += 2.6;
    flag.rotation.y = Math.atan2(-sample.tangent.x, -sample.tangent.z) + Math.PI / 2;
    group.add(flag);
  }

  return group;
}
