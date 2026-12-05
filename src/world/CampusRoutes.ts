// Game-scale schematic of the SYSU Zhuhai campus, north is -Z.
// References (public university campus maps, not survey coordinates):
// https://www.sysu.edu.cn/sysuen/index/Visitors.htm
// https://sges.sysu.edu.cn/node/970
// Main avenue, western teaching-area roads, northern dormitory branch and
// southern lakeside return roads are simplified and widened for racing.
// All edges are bidirectional in the game; real traffic restrictions do not apply.
type Point = [number, number];
export const CAMPUS_TRACK_ID = 'sysu-zhuhai';
export const CAMPUS_JUNCTIONS: Point[] = ([
  [-320, -100], [-150, -55], [20, -5], [270, 65], // 0–3: main avenue
  [-320, 45], [-165, 100], [-5, 145], // 4–6: western / teaching area
  [55, 300], [210, 350], [300, 205], // 7–9: southern lakeside return
  [-145, -245], [10, -205], // 10–11: northern dormitory branch
] as Point[]).map(([x, z]): Point => [x * 1.3, z * 1.3]);
export const CAMPUS_EDGES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [0, 4], [4, 5], [5, 6], [6, 2],
  [1, 5], [6, 7], [7, 8], [8, 9], [9, 3], [1, 10], [10, 11], [11, 2],
];
export const CAMPUS_ROADS: Point[][] = CAMPUS_EDGES.map(([a, b]) => [CAMPUS_JUNCTIONS[a]!, CAMPUS_JUNCTIONS[b]!]);

export function campusRoadDistance(x: number, z: number, road: readonly Point[]): number {
  const [a,b] = road;
  if (!a || !b) return Infinity;
  const dx=b[0]-a[0], dz=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/Math.max(dx*dx+dz*dz,1e-9)));
  return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz);
}

function edgeLength(a: number, b: number): number {
  const p = CAMPUS_JUNCTIONS[a]!;
  const q = CAMPUS_JUNCTIONS[b]!;
  return Math.hypot(p[0] - q[0], p[1] - q[1]);
}

function findCycles(): number[][] {
  const neighbors: number[][] = CAMPUS_JUNCTIONS.map(() => []);
  for (const [a, b] of CAMPUS_EDGES) {
    neighbors[a]!.push(b);
    neighbors[b]!.push(a);
  }
  const cycles: { nodes: number[]; length: number }[] = [];
  // Each simple cycle is enumerated once: smallest node first, one orientation.
  for (let start = 0; start < neighbors.length; start += 1) {
    const visit = (path: number[]): void => {
      for (const next of neighbors[path[path.length - 1]!]!) {
        if (next === start && path.length >= 4 && path[1]! < path[path.length - 1]!) {
          const length = path.reduce((sum, node, i) => sum + edgeLength(node, path[(i + 1) % path.length]!), 0);
          if (length >= 715 && length <= 2340) cycles.push({ nodes: path, length });
        } else if (next > start && !path.includes(next)) {
          visit([...path, next]);
        }
      }
    };
    visit([start]);
  }
  return cycles.sort((a, b) => a.length - b.length).map(({ nodes }) => nodes);
}

function racePoints(nodes: number[], closed: boolean): Point[] {
  const points: Point[] = [];
  let longest = 0;
  let start = 0;
  for (let i = 0; i < nodes.length - (closed ? 0 : 1); i += 1) {
    const a = CAMPUS_JUNCTIONS[nodes[i]!]!;
    const b = CAMPUS_JUNCTIONS[nodes[(i + 1) % nodes.length]!]!;
    const length = edgeLength(nodes[i]!, nodes[(i + 1) % nodes.length]!);
    if (length > longest) {
      longest = length;
      start = points.length + 2; // start grid on the middle of a straight
    }
    // Trim junction corners before the existing Catmull-Rom smoothing.
    const cut = Math.min(24 / length, 0.15);
    const fractions = [cut, 1 / 3, 0.5, 2 / 3, 1 - cut];
    if (!closed && i === 0) fractions.unshift(0);
    if (!closed && i === nodes.length - 2) fractions.push(1);
    for (const t of fractions) {
      points.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return closed ? [...points.slice(start), ...points.slice(0, start)] : points;
}

export type CampusRoute = { id: string; name: string; nodes: number[]; points: Point[]; closed: boolean };
export function campusRouteEdges(route: Pick<CampusRoute, 'nodes' | 'closed'>): [number, number][] {
  return route.nodes.slice(0, route.closed ? undefined : -1).map((node, i) =>
    [node, route.nodes[(i + 1) % route.nodes.length]!] );
}

// Edge-simple trails may revisit a junction, but never immediately reverse or reuse a road.
const openTrails: number[][] = [
  [0,4,5,6,7,8,9,3], [10,11,2,3,9,8,7,6,5,4],
  [4,0,1,10,11,2,6,7,8,9,3], [10,1,0,4,5,6,2,3,9],
  [0,1,10,11,2,1,5,6,7,8,9,3],
  [11,10,1,5,4,0,1,2,6,7,8,9,3],
];
// Two loops meet at junction 1, traversing different roads on each visit.
const crossingLoops: number[][] = [[1,0,4,5,1,10,11,2]];
const edgeKeys = new Set(CAMPUS_EDGES.map(([a,b]) => [Math.min(a,b), Math.max(a,b)].join(':')));
const candidates = [
  ...findCycles().map(nodes => ({ nodes, closed: true })),
  ...crossingLoops.map(nodes => ({ nodes, closed: true })),
  ...openTrails.map(nodes => ({ nodes, closed: false })),
].filter(route => {
  const keys = campusRouteEdges(route).map(([a,b]) => [Math.min(a,b),Math.max(a,b)].join(':'));
  return keys.every(key => edgeKeys.has(key)) && new Set(keys).size === keys.length;
});
export const CAMPUS_ROUTES: CampusRoute[] = candidates.flatMap((route, index) =>
  [false, true].map(reverse => {
    const nodes = reverse ? [...route.nodes].reverse() : [...route.nodes];
    const crossing = new Set(nodes).size < nodes.length;
    return { id: `${CAMPUS_TRACK_ID}:campus-v2:${index + 1}:${reverse ? 'reverse' : 'forward'}`,
      name: `路线 ${index + 1} · ${route.closed ? '环线' : '单程'}${crossing ? '·交叉' : ''} · ${reverse ? '反向' : '正向'}`,
      nodes, closed: route.closed, points: racePoints(nodes, route.closed) };
  }),
);

export function selectCampusRoute(seed: number): CampusRoute {
  // Independently mix the existing race seed; obstacle RNG remains unchanged.
  let hash = (seed >>> 0) ^ 0x9e3779b9;
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  hash = (hash ^ (hash >>> 16)) >>> 0;
  return CAMPUS_ROUTES[hash % CAMPUS_ROUTES.length]!;
}
