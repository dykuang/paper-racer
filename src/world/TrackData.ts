import { CAMPUS_ROUTES, CAMPUS_TRACK_ID, selectCampusRoute } from './CampusRoutes';

export type TrackKind = 'race' | 'tutorial';

export type TrackTheme = {
  road: number;
  grass: number;
  sky: [number, number];
  accent: number;
};

export type FoldZone = { center: number; halfWidth: number; height: number; phase: number; triggered?: boolean };

export type TrackDef = {
  id: string;
  name: string;
  nameEn: string;
  layoutId?: string;
  layoutName?: string;
  kind: TrackKind;
  closed: boolean;
  width: number;
  laps: number;
  points: [number, number][];
  obstacleDensity: number;
  difficulty: 1 | 2 | 3;
  theme: TrackTheme;
  folds?: readonly FoldZone[];
};

export const TUTORIAL_TRACK: TrackDef = {
  id: 'tutorial',
  name: '教学关卡',
  nameEn: 'Driving School',
  kind: 'tutorial',
  closed: false,
  width: 18,
  laps: 0,
  obstacleDensity: 0,
  difficulty: 1,
  points: [
    [0, 0],
    [0, -80],
    [0, -165],
    [18, -225],
    [62, -238],
    [78, -190],
    [78, -105],
    [78, -20],
  ],
  theme: { road: 0x868b8f, grass: 0xd6dcc4, sky: [0xfdf8ee, 0xd8e5e3], accent: 0xd3775c },
};

export const PAPER_LOOP: TrackDef = {
  id: 'paper-loop',
  name: '纸环赛道',
  nameEn: 'Paper Loop',
  kind: 'race',
  closed: true,
  width: 16,
  laps: 3,
  obstacleDensity: 0.02,
  difficulty: 1,
  points: [
    [0, 0],
    [60, -8],
    [110, -38],
    [155, -48],
    [190, -92],
    [180, -158],
    [150, -203],
    [105, -210],
    [60, -238],
    [5, -250],
    [-48, -231],
    [-92, -238],
    [-145, -204],
    [-165, -150],
    [-143, -103],
    [-102, -75],
    [-65, -55],
    [-45, -19],
  ],
  theme: { road: 0x848a8f, grass: 0xcdd8bd, sky: [0xfdf8ee, 0xd8e5e3], accent: 0xe2725b },
};

export const FOLD_VALLEY: TrackDef = {
  id: 'fold-valley',
  name: '折谷',
  nameEn: 'Fold Valley',
  kind: 'race',
  closed: true,
  width: 13,
  laps: 3,
  obstacleDensity: 0.05,
  difficulty: 2,
  points: [
    [175, -125],
    [145, -78],
    [95, -72],
    [65, -32],
    [20, -8],
    [-25, -35],
    [-70, -18],
    [-125, -48],
    [-155, -95],
    [-132, -138],
    [-160, -182],
    [-125, -230],
    [-75, -242],
    [-25, -215],
    [20, -247],
    [75, -232],
    [112, -195],
    [155, -190],
  ],
  theme: { road: 0x8b8880, grass: 0xbccdb2, sky: [0xf7f2e6, 0xd6e4df], accent: 0x3f7c7a },
};

/** A separate fantasy layout: the original Fold Valley and campus stay unchanged. */
export const FOLD_WORKSHOP: TrackDef = {
  ...FOLD_VALLEY, id: 'fold-workshop', name: '折纸机关赛道', nameEn: 'Paper Fold Workshop',
  theme: { ...FOLD_VALLEY.theme, accent: 0xb8673c },
  difficulty: 3, laps: 3,
  folds: [
    { center: .19, halfWidth: .032, height: 4.4, phase: 0 },
    { center: .48, halfWidth: .032, height: 4.8, phase: 6, triggered: true },
    { center: .78, halfWidth: .032, height: 4.2, phase: 12 },
  ],
};

/** Route progress is measured on the immutable reference course. */
export function inFoldZone(def: TrackDef, alongT: number, padding = 0): boolean {
  return def.folds?.some(zone => Math.abs(alongT - zone.center) <= zone.halfWidth + padding) ?? false;
}

export const KRAFT_CANYON: TrackDef = {
  id: 'kraft-canyon',
  name: '牛皮峡谷',
  nameEn: 'Kraft Canyon',
  kind: 'race',
  closed: true,
  width: 10,
  laps: 4,
  obstacleDensity: 0.09,
  difficulty: 3,
  points: [
    [175, -130],
    [142, -95],
    [112, -78],
    [110, -35],
    [75, -15],
    [40, -48],
    [0, -65],
    [-40, -45],
    [-75, -15],
    [-110, -35],
    [-112, -78],
    [-145, -95],
    [-175, -130],
    [-145, -166],
    [-112, -182],
    [-110, -225],
    [-75, -245],
    [-40, -212],
    [0, -195],
    [40, -215],
    [75, -245],
    [110, -225],
    [112, -182],
    [145, -165],
  ],
  theme: { road: 0x847a70, grass: 0xc4b493, sky: [0xfbf0dd, 0xe2d6c0], accent: 0xf0b429 },
};

export const SYSU_ZHUHAI: TrackDef = {
  id: CAMPUS_TRACK_ID,
  name: '中山大学珠海校区',
  nameEn: 'SYSU Zhuhai Campus',
  kind: 'race',
  closed: true,
  width: 14,
  laps: 3,
  obstacleDensity: 0.035,
  difficulty: 2,
  points: CAMPUS_ROUTES[0]!.points,
  theme: { road: 0x858b91, grass: 0xc6d7b9, sky: [0xf7f4e8, 0xcce3e5], accent: 0xa43b48 },
};

export function resolveRaceTrack(def: TrackDef, seed: number): TrackDef {
  if (def.id !== CAMPUS_TRACK_ID) return def;
  const route = selectCampusRoute(seed);
  return { ...SYSU_ZHUHAI, closed: route.closed, laps: route.closed ? 3 : 1,
    points: route.points, layoutId: route.id, layoutName: route.name };
}

export const RACE_TRACKS: TrackDef[] = [PAPER_LOOP, FOLD_VALLEY, KRAFT_CANYON, SYSU_ZHUHAI, FOLD_WORKSHOP];
export const TRACKS: TrackDef[] = [TUTORIAL_TRACK, ...RACE_TRACKS];

export function getTrackDef(id: string | null | undefined): TrackDef {
  return TRACKS.find((track) => track.id === id) ?? PAPER_LOOP;
}
