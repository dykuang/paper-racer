import * as THREE from 'three';

export function createCockpit(): { root: THREE.Group; wheel: THREE.Group } {
  const root = new THREE.Group();
  root.visible = false;
  const material = new THREE.MeshBasicMaterial({ color: 0x34332f, depthTest: false });
  const accent = new THREE.MeshBasicMaterial({ color: 0xc3a77c, depthTest: false });
  const addBox = (width: number, height: number, x: number, y: number, angle = 0): void => {
    const box = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    box.position.set(x, y, -0.9);
    box.rotation.z = angle;
    box.renderOrder = 100;
    root.add(box);
  };
  addBox(2.4, 0.26, 0, -0.55);
  addBox(0.065, 1.5, -0.75, 0.05, -0.24);
  addBox(0.065, 1.5, 0.75, 0.05, 0.24);

  const wheel = new THREE.Group();
  wheel.position.set(0, -0.34, -0.82);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 6, 24), material);
  ring.renderOrder = 101;
  wheel.add(ring);
  for (let i = 0; i < 3; i += 1) {
    const spoke = new THREE.Mesh(new THREE.PlaneGeometry(0.025, 0.18), material);
    spoke.position.y = -0.08;
    const pivot = new THREE.Group();
    pivot.rotation.z = i * Math.PI * 2 / 3;
    spoke.renderOrder = 101;
    pivot.add(spoke);
    wheel.add(pivot);
  }
  const hub = new THREE.Mesh(new THREE.CircleGeometry(0.045, 12), accent);
  hub.renderOrder = 102;
  wheel.add(hub);
  root.add(wheel);
  return { root, wheel };
}
