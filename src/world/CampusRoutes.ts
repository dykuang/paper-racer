// Game-scale schematic of the SYSU Zhuhai campus, north is -Z.
// References (public university campus maps, not survey coordinates):
// https://www.sysu.edu.cn/sysuen/index/Visitors.htm
// https://sges.sysu.edu.cn/node/970
// Main avenue, western teaching-area roads, northern dormitory branch and
// southern lakeside return roads are simplified and widened for racing.
// All edges are bidirectional in the game; real traffic restrictions do not apply.
type Point = [number, number];
export const CAMPUS_TRACK_ID = 'sysu-zhuhai';
const JUNCTIONS: Point[] = ([
  [-320, -100], [-150, -55], [20, -5], [270, 65], // 0–3: main avenue
  [-320, 45], [-165, 100], [-5, 145], // 4–6: western / teaching area
  [55, 300], [210, 350], [300, 205], // 7–9: southern lakeside return
  [-145, -245], [10, -205], // 10–11: northern dormitory branch
] as Point[]).map(([x, z]): Point => [x * 1.3, z * 1.3]);
export const CAMPUS_EDGES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [0, 4], [4, 5], [5, 6], [6, 2],
  [1, 5], [6, 7], [7, 8], [8, 9], [9, 3], [1, 10], [10, 11], [11, 2],
];
export const CAMPUS_ROADS: Point[][] = CAMPUS_EDGES.map(([a, b]) => [JUNCTIONS[a]!, JUNCTIONS[b]!]);

function edgeLength(a: number, b: number): number {
  const p = JUNCTIONS[a]!;
  const q = JUNCTIONS[b]!;
  return Math.hypot(p[0] - q[0], p[1] - q[1]);
}

function findCycles(): number[][] {
  const neighbors: number[][] = JUNCTIONS.map(() => []);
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

function racePoints(nodes: number[]): Point[] {
  const points: Point[] = [];
  let longest = 0;
  let start = 0;
  for (let i = 0; i < nodes.length; i += 1) {
    const a = JUNCTIONS[nodes[i]!]!;
    const b = JUNCTIONS[nodes[(i + 1) % nodes.length]!]!;
    const length = edgeLength(nodes[i]!, nodes[(i + 1) % nodes.length]!);
    if (length > longest) {
      longest = length;
      start = points.length + 2; // start grid on the middle of a straight
    }
    // Trim junction corners before the existing Catmull-Rom smoothing.
    const cut = Math.min(24 / length, 0.15);
    for (const t of [cut, 1 / 3, 0.5, 2 / 3, 1 - cut]) {
      points.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return [...points.slice(start), ...points.slice(0, start)];
}

export type CampusRoute = { id: string; name: string; nodes: number[]; points: Point[] };

// Version the layout IDs whenever the network or geometry changes so records
// from different courses/directions are never compared.
export const CAMPUS_ROUTES: CampusRoute[] = findCycles().flatMap((cycle, index) =>
  [false, true].map((reverse) => {
    const nodes = reverse ? [...cycle].reverse() : [...cycle];
    return {
      id: `${CAMPUS_TRACK_ID}:campus-v1:${index + 1}:${reverse ? 'reverse' : 'forward'}`,
      name: `路线 ${index + 1} · ${reverse ? '反向' : '正向'}`,
      nodes,
      points: racePoints(nodes),
    };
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
