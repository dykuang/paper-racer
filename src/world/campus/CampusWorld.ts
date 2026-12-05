import * as THREE from 'three';
import { createPaperMaterial } from '../PaperMaterial';
import { createCampusRoadNetwork } from '../TrackBuilder';
import { TOUR_BOUNDS, TOUR_ROAD_WIDTH } from './CampusTourData';
import { createCampusLandmarks } from './CampusLandmarks';
import { createCampusTerrain } from './CampusTerrain';
import { createCampusVegetation } from './CampusVegetation';

// A bounded, layered cardstock atlas; verified natural terrain is added in M3.
export function createCampusWorld(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'campus-tour-world';
  const b = TOUR_BOUNDS;
  function slab(color: number, height: number, y: number, extra: number) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.width + extra, height, b.depth + extra),
      createPaperMaterial('cardstock', color));
    mesh.position.set(b.x, y, b.z);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  slab(0xa68a69, 9, -16.5, 36);
  slab(0xe9dfc8, 8, -8, 18);
  slab(0xa5b98b, 4, -2.025, 0);
  group.add(createCampusTerrain(), createCampusRoadNetwork(TOUR_ROAD_WIDTH), createCampusLandmarks(), createCampusVegetation());
  return group;
}
