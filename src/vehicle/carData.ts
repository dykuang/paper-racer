export type CarUnlock =
  | { kind: 'open' }
  | { kind: 'bestLap'; seconds: number }
  | { kind: 'races'; races: number }
  | { kind: 'bestLapOrRaces'; seconds: number; races: number };

export type CarSpec = {
  id: string;
  name: string;
  nameEn: string;
  tagline: string;
  mass: number;
  engineForce: number;
  topSpeed: number;
  brakeForce: number;
  dragCoef: number;
  rollResist: number;
  wheelbase: number;
  maxSteerDeg: number;
  bodyColor: number;
  accentColor: number;
  stats: { speed: number; accel: number; handling: number };
  unlock: CarUnlock;
  unlockHint: string;
};

export const PAPER_DART: CarSpec = {
  id: 'paper-dart',
  name: 'Paper Dart',
  nameEn: '纸镖',
  tagline: '均衡，适合第一次上场',
  mass: 820,
  engineForce: 9500,
  topSpeed: 168,
  brakeForce: 15000,
  dragCoef: 0.32,
  rollResist: 8.5,
  wheelbase: 2.55,
  maxSteerDeg: 32,
  bodyColor: 0xf4efe4,
  accentColor: 0xe2725b,
  stats: { speed: 0.58, accel: 0.62, handling: 0.66 },
  unlock: { kind: 'open' },
  unlockHint: '初始可用',
};

export const ORIGAMI_BOLT: CarSpec = {
  id: 'origami-bolt',
  name: 'Origami Bolt',
  nameEn: '折电',
  tagline: '极速最高，抓地偏弱',
  mass: 780,
  engineForce: 12500,
  topSpeed: 212,
  brakeForce: 16000,
  dragCoef: 0.28,
  rollResist: 7.0,
  wheelbase: 2.62,
  maxSteerDeg: 28,
  bodyColor: 0xf6f1e4,
  accentColor: 0x2b2b2b,
  stats: { speed: 0.92, accel: 0.8, handling: 0.42 },
  unlock: { kind: 'open' },
  unlockHint: '初始可用',
};

export const KRAFT_KART: CarSpec = {
  id: 'kraft-kart',
  name: 'Kraft Kart',
  nameEn: '牛皮卡丁',
  tagline: '起步凶猛，过弯扎实',
  mass: 640,
  engineForce: 11000,
  topSpeed: 144,
  brakeForce: 17000,
  dragCoef: 0.36,
  rollResist: 9.5,
  wheelbase: 2.30,
  maxSteerDeg: 38,
  bodyColor: 0xd9c3a0,
  accentColor: 0x3f7c7a,
  stats: { speed: 0.34, accel: 0.96, handling: 0.9 },
  unlock: { kind: 'open' },
  unlockHint: '初始可用',
};

export const CRANE_CRUISER: CarSpec = {
  id: 'crane-cruiser',
  name: 'Crane Cruiser',
  nameEn: '折鹤巡洋',
  tagline: '重型底盘，稳定但迟缓',
  mass: 980,
  engineForce: 10500,
  topSpeed: 158,
  brakeForce: 18500,
  dragCoef: 0.34,
  rollResist: 9.0,
  wheelbase: 2.75,
  maxSteerDeg: 30,
  bodyColor: 0x8fa4b3,
  accentColor: 0xf0b429,
  stats: { speed: 0.5, accel: 0.44, handling: 0.36 },
  unlock: { kind: 'bestLapOrRaces', seconds: 60, races: 5 },
  unlockHint: '单圈 < 60 s 或完成 5 场比赛解锁',
};

export const CARS: CarSpec[] = [PAPER_DART, ORIGAMI_BOLT, KRAFT_KART, CRANE_CRUISER];

export type DriverProgress = { bestLap: number; racesCompleted: number };

export function isCarUnlocked(spec: CarSpec, progress: DriverProgress): boolean {
  const unlock = spec.unlock;
  if (unlock.kind === 'open') return true;
  if (unlock.kind === 'bestLap') return progress.bestLap < unlock.seconds;
  if (unlock.kind === 'races') return progress.racesCompleted >= unlock.races;
  return progress.bestLap < unlock.seconds || progress.racesCompleted >= unlock.races;
}

export function getCar(id: string | null | undefined): CarSpec {
  return CARS.find((car) => car.id === id) ?? PAPER_DART;
}
