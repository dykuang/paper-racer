import * as THREE from 'three';
import { isSharedPaperTexture } from './PaperMaterial';
export function disposeScene(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    if (mesh.material) for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material);
    if (object instanceof THREE.InstancedMesh) object.dispose();
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) {
    const map = (material as THREE.MeshStandardMaterial).map;
    if (map && !isSharedPaperTexture(map)) textures.add(map);
    material.dispose();
  }
  for (const texture of textures) texture.dispose();
}
