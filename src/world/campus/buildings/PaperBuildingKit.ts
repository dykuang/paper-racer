import * as THREE from 'three';
import { createPaperMaterial } from '../../PaperMaterial';

export function paperPalette() {
  return {
    ivory: createPaperMaterial('cardstock', 0xeee8d8, {roughness:1,metalness:0}),
    edge: createPaperMaterial('cutEdge', 0xb6a78e),
    white: createPaperMaterial('cardstock', 0xf8f3e6, {roughness:1,metalness:0}),
    glass: createPaperMaterial('cardstock', 0x527d7c, {roughness:1,metalness:0}),
    glassLight: createPaperMaterial('cardstock', 0x86aaa1, {roughness:1,metalness:0}),
    shadow: createPaperMaterial('cardstock', 0x3e5d5a, {roughness:1,metalness:0}),
    roof: createPaperMaterial('cardstock', 0x607f77, {roughness:1,metalness:0}),
    red: createPaperMaterial('cardstock', 0xb65543, {roughness:1,metalness:0}),
    blue: createPaperMaterial('cardstock', 0x386aa8, {roughness:1,metalness:0}),
    yellow: createPaperMaterial('cardstock', 0xd7b548, {roughness:1,metalness:0}),
    orange: createPaperMaterial('cardstock', 0xbc704d, {roughness:1,metalness:0}),
    stone: createPaperMaterial('cardstock', 0xc9bd9f, {roughness:1,metalness:0}),
  };
}
export type Palette = ReturnType<typeof paperPalette>;
export type Box = [x:number,y:number,z:number,w:number,h:number,d:number];
export function box(parent: THREE.Group, material: THREE.Material, x: number, y: number, z: number,
  w: number, h: number, d: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), material);
  mesh.position.set(x,y,z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh); return mesh;
}
// Hundreds of printed panels and strips share one geometry and draw call per material.
export function boxes(parent: THREE.Group, material: THREE.Material, items: Box[]) {
  if (!items.length) return;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1), material, items.length);
  const matrix = new THREE.Matrix4();
  const pos = new THREE.Vector3(), scale = new THREE.Vector3(), q = new THREE.Quaternion();
  items.forEach(([x,y,z,w,h,d], i) => mesh.setMatrixAt(i, matrix.compose(pos.set(x,y,z),q,scale.set(w,h,d))));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingBox(); mesh.computeBoundingSphere();
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
}
export function place(parent: THREE.Group, name: string, x: number, z: number, yaw: number) {
  const g = new THREE.Group(); g.name = name; g.position.set(x,0,z); g.rotation.y = yaw; parent.add(g); return g;
}
export function foldedPlate(parent: THREE.Group, shape: THREE.Shape, face: THREE.Material, edge: THREE.Material,
  x: number, y: number, z: number, thickness: number) {
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 32 });
  const mesh = new THREE.Mesh(geometry, [face,edge]);
  mesh.position.set(x,y,z-thickness/2);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh); return mesh;
}

// Papercraft-inspired folded box roof: two real cardstock panels with distinct
// faces and cut edges plus folded gable closures. A ridge is a fold, not a cut.
export function foldedRoof(parent:THREE.Group,p:Palette,x:number,y:number,z:number,w:number,d:number,rise:number) {
  const slope=Math.atan2(rise,d/2), length=Math.hypot(rise,d/2);
  for(const side of [-1,1]){
    const panel=new THREE.Mesh(new THREE.BoxGeometry(w,.32,length),[p.edge,p.edge,p.roof,p.roof,p.edge,p.edge]);
    panel.position.set(x,y+rise/2,z+side*d/4);
    panel.rotation.x=side*slope;
    panel.castShadow=panel.receiveShadow=true;parent.add(panel);
    const lip=box(parent,p.white,x,y+.07,z+side*d/2,w,.13,.27);
    lip.name='roof-lit-cut-lip';
  }
  const shape=new THREE.Shape();shape.moveTo(-d/2,0);shape.lineTo(0,rise);shape.lineTo(d/2,0);shape.closePath();
  for(const side of [-1,1]){
    const g=foldedPlate(parent,shape,p.ivory,p.edge,x+side*(w/2-.18),y,z,.3);
    g.rotation.y=Math.PI/2;g.position.z=z;
  }
}
