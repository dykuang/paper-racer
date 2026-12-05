import { tourRoadDistance,TEACH_CROSS_X,TEACH_CROSS_Z } from './CampusTourData';

export type LandmarkId = 'library' | 'administration' | 'teaching' | 'rainbow';
export type Footprint = { x: number; z: number; width: number; depth: number; yaw: number };
export type Landmark = { id: LandmarkId; name: string; x: number; z: number; yaw: number; height: number; focus: number };

// Approximate alignment to the v3 hand-traced 1271 × 889 plan, not survey/GPS data.
// The old library/administration book, teaching axis and southern entry are distinct
// from the new library project. Keep local building dimensions in game metres.
const plan = (x: number, z: number): [number, number] => [(x - 650) * 1.35, (z - 445) * 1.35];
const [bookX, bookZ] = plan(865, 643);
const [teachX, teachZ] = plan(865, 425);
const [gateX, gateZ] = plan(919, 805);
export const BOOK_WING_WIDTH = 39, BOOK_WING_DEPTH = 25, BOOK_HEIGHT = 48;
export const TEACH_LENGTH = 486, TEACH_DEPTH = 30, TEACH_HEIGHT = 22.6;
export const TEACH_CLEAR_HEIGHT=8.5;
export const TEACH_PASSAGE={x:TEACH_CROSS_X,z:TEACH_CROSS_Z,halfWidth:11};
export const GATE_SPAN = 52, GATE_RISE = 17;
export const LANDMARKS: readonly Landmark[] = [
  { id: 'library', name: '图书馆（旧馆）', x: bookX - 22, z: bookZ, yaw: -0.31, height: BOOK_HEIGHT, focus: 160 },
  { id: 'administration', name: '行政楼', x: bookX + 22, z: bookZ, yaw: 0.31, height: BOOK_HEIGHT, focus: 160 },
  { id: 'teaching', name: '公共教学楼', x: teachX, z: teachZ, yaw: -Math.PI / 2, height: TEACH_HEIGHT, focus: 850 },
  { id: 'rainbow', name: '彩虹门', x: gateX, z: gateZ, yaw: Math.atan2(24, 20), height: GATE_RISE, focus: 150 },
];
export const landmark = (id: LandmarkId): Landmark => LANDMARKS.find(l => l.id === id)!;
export const BOOK_CONNECTOR: Footprint = { x: bookX, z: bookZ - 1, width: 16, depth: 19, yaw: 0 };

export function localPoint(origin: Pick<Landmark, 'x'|'z'|'yaw'>, x: number, z: number) {
  return { x: origin.x + x * Math.cos(origin.yaw) + z * Math.sin(origin.yaw),
    z: origin.z - x * Math.sin(origin.yaw) + z * Math.cos(origin.yaw) };
}
export function localFootprint(origin: Landmark, x: number, z: number, width: number, depth: number): Footprint {
  return { ...localPoint(origin, x, z), width, depth, yaw: origin.yaw };
}

// Ground-level piloti: all upper floors can span roads, but columns never occupy
// the drivable road ribbon (6.16 m half-width) or its vehicle clearance margin.
export const TEACH_PIERS = (() => {
  const result: { x: number; z: number }[] = [];
  const building = landmark('teaching');
  for (let x = -TEACH_LENGTH / 2 + 6; x <= TEACH_LENGTH / 2 - 6; x += 12) {
    for (const z of [-11, 11]) {
      const world = localPoint(building, x, z);
      if (tourRoadDistance(world.x, world.z) >= 12 && Math.abs(world.z-TEACH_PASSAGE.z)>TEACH_PASSAGE.halfWidth) result.push({ x, z });
    }
  }
  return result;
})();
export const GATE_FEET = [-26, -17, 17, 26];
export const LANDMARK_FOOTPRINTS: readonly Footprint[] = [
  ...(['library','administration'] as const).map(id => localFootprint(landmark(id), 0, 0, BOOK_WING_WIDTH + 1.4, BOOK_WING_DEPTH + 1.4)),
  BOOK_CONNECTOR,
  ...TEACH_PIERS.map(p => localFootprint(landmark('teaching'), p.x, p.z, 2.4, 2.4)),
  ...GATE_FEET.map(x => localFootprint(landmark('rainbow'), x, 0, 3.5, 5)),
];

export function insideLandmark(x: number, z: number, margin = 0): boolean {
  return LANDMARK_FOOTPRINTS.some(f => {
    const dx = x - f.x, dz = z - f.z, c = Math.cos(f.yaw), s = Math.sin(f.yaw);
    return Math.abs(dx * c - dz * s) <= f.width / 2 + margin &&
      Math.abs(dx * s + dz * c) <= f.depth / 2 + margin;
  });
}
