import * as THREE from 'three';

export const PAPER_PRESETS = {
  cardstock: { grain: 12, fiber: 9, tileMeters: 0.65, roughness: 0.88 },
  kraft: { grain: 20, fiber: 16, tileMeters: 0.8, roughness: 0.98 },
  road: { grain: 10, fiber: 5, tileMeters: 2, roughness: 0.96 },
  landscape: { grain: 9, fiber: 7, tileMeters: 2.5, roughness: 1 },
  cutEdge: { grain: 16, fiber: 22, tileMeters: 0.5, roughness: 0.98 },
} as const;
export type PaperKind = keyof typeof PAPER_PRESETS;
export const PAPER_SIZE = 128;
function noise(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seed;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
export function generatePaperPixels(kind: PaperKind, seed = 731): Uint8Array {
  const { grain, fiber } = PAPER_PRESETS[kind];
  const size = PAPER_SIZE, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let strand = 0;
    for (let j = -3; j <= 3; j++) strand += noise((x + j + size) % size, y, seed ^ 9187);
    const ridge = kind === 'cutEdge' ? 6 * (1 + Math.cos(y * Math.PI / 4)) : 0;
    const value = Math.round(255 - grain * noise(x, y, seed) - fiber * strand / 7 - ridge);
    const i = (y * size + x) * 4;
    data[i] = data[i+1] = data[i+2] = value; data[i+3] = 255;
  }
  return data;
}
const cache = new Map<string, { texture: THREE.DataTexture; references: number }>();
const managed = new WeakSet<THREE.Texture>();
export const isSharedPaperTexture = (texture: THREE.Texture): boolean => managed.has(texture);
export const paperCacheSize = (): number => cache.size;
export function createPaperMaterial(kind: PaperKind, color: THREE.ColorRepresentation,
  options: THREE.MeshStandardMaterialParameters = {}, seed = 731): THREE.MeshStandardMaterial {
  const key = kind + ':' + (seed | 0);
  let entry = cache.get(key);
  if (!entry) {
    const texture = new THREE.DataTexture(generatePaperPixels(kind, seed | 0), PAPER_SIZE, PAPER_SIZE);
    texture.name = 'paper:' + key;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    managed.add(texture);
    entry = { texture, references: 0 }; cache.set(key, entry);
  }
  entry.references++;
  const retained = entry;
  const material = new THREE.MeshStandardMaterial({
    color, roughness: PAPER_PRESETS[kind].roughness, flatShading: true, ...options, map: entry.texture,
  });
  material.userData.paperKind = kind;
  const release = () => {
    material.removeEventListener('dispose', release);
    if (--retained.references === 0) { retained.texture.dispose(); cache.delete(key); }
  };
  material.addEventListener('dispose', release);
  return material;
}
export function paperGroundUV(geometry: THREE.BufferGeometry, kind: PaperKind): void {
  const p = geometry.getAttribute('position'), uv = new Float32Array(p.count * 2);
  const tile = PAPER_PRESETS[kind].tileMeters;
  for (let i = 0; i < p.count; i++) { uv[i*2] = p.getX(i)/tile; uv[i*2+1] = p.getZ(i)/tile; }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
export function paperFoldUV(geometry: THREE.BufferGeometry, kind: PaperKind): THREE.BufferGeometry {
  const result = geometry.index ? geometry.toNonIndexed() : geometry;
  if (result !== geometry) geometry.dispose();
  const p = result.getAttribute('position'), uv = new Float32Array(p.count * 2);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  const tile = PAPER_PRESETS[kind].tileMeters;
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i+1); c.fromBufferAttribute(p, i+2);
    n.subVectors(b,a).cross(c.sub(a));
    const x = Math.abs(n.x), y = Math.abs(n.y), z = Math.abs(n.z);
    for (let j = i; j < i+3; j++) {
      uv[j*2] = (x >= y && x >= z ? p.getZ(j) : p.getX(j))/tile;
      uv[j*2+1] = (y >= x && y >= z ? p.getZ(j) : p.getY(j))/tile;
    }
  }
  result.setAttribute('uv', new THREE.BufferAttribute(uv,2));
  return result;
}
