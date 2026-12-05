import * as THREE from 'three';
import { paperPalette } from './buildings/PaperBuildingKit';
import { createBookBuildings } from './buildings/BookBuildings';
import { createTeachingBuilding } from './buildings/TeachingBuilding';
import { createRainbowGate } from './buildings/RainbowGate';
import { createCampusDistricts } from './buildings/CampusDistricts';

export function createCampusLandmarks(): THREE.Group {
  const group=new THREE.Group(); group.name='campus-landmarks';
  const p=paperPalette();
  createBookBuildings(group,p);
  createTeachingBuilding(group,p);
  createRainbowGate(group,p);
  group.add(createCampusDistricts(p));
  return group;
}
