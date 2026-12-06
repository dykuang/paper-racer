import {createLakeFeatures} from './CampusLakeFeatures';
import {createGardenDetails,createSportsTerrace,createBasketballTerrace} from './CampusLandscape';
import * as THREE from 'three';
import {createReliefGround} from './CampusGround';
import { createPaperMaterial } from '../PaperMaterial';
import { createTourPaving } from './CampusPaving';
import { TOUR_BOUNDS } from './CampusTourData';
import { createCampusLandmarks } from './CampusLandmarks';
import { createCampusTerrain } from './CampusTerrain';
import { createCampusVegetation } from './CampusVegetation';
import { createStreetScenery } from './CampusStreetScenery';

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
  slab(0xadb990, 1, -3.525, 0);
  group.add(createReliefGround(createPaperMaterial('landscape',0xadb990,{roughness:1})));
  group.add(createCampusTerrain(), createTourPaving(), createCampusLandmarks(), createCampusVegetation(), createStreetScenery(),createGardenDetails(),createSportsTerrace(),createBasketballTerrace(),createLakeFeatures());
  return group;
}
