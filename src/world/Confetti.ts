import * as THREE from 'three';

const POOL = 120;
const LIFETIME = 0.9;
const GRAVITY = 14;

export class Confetti {
  readonly mesh: THREE.InstancedMesh;
  private readonly positions = new Float32Array(POOL * 3);
  private readonly velocities = new Float32Array(POOL * 3);
  private readonly ages = new Float32Array(POOL).fill(LIFETIME);
  private readonly spin = new Float32Array(POOL);
  private readonly transform = new THREE.Object3D();
  private cursor = 0;
  private burstCooldown = 0;
  private readonly sizes = new Float32Array(POOL);

  constructor() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([
      -0.12, 0, -0.1, 0.12, 0, -0.1, 0, 0, 0.14,
    ], 3));
    geometry.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(
      geometry,
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
      POOL,
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    for (let i = 0; i < POOL; i += 1) this.hide(i);
  }

  burst(x: number, z: number, strength: number, colors: readonly number[], y = 0): void {
    if (strength < 2 || !colors.length || this.burstCooldown > 0) return;
    this.burstCooldown = 0.045;
    const bounded = Math.min(strength, 22);
    const count = Math.min(POOL / 3, Math.round(3 + bounded * 1.6));
    const color = new THREE.Color();
    for (let n = 0; n < count; n += 1) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % POOL;
      const angle = Math.random() * Math.PI * 2;
      const speed = 1 + Math.random() * (1 + bounded * 0.22);
      this.positions.set([x, y + 0.5, z], i * 3);
      this.velocities.set([Math.cos(angle) * speed, 1.2 + Math.random() * Math.min(3.5, bounded * 0.16), Math.sin(angle) * speed], i * 3);
      this.ages[i] = 0;
      this.sizes[i] = 0.55 + bounded * 0.025 + Math.random()*0.35;
      this.spin[i] = (Math.random() - 0.5) * 18;
      this.mesh.setColorAt(i, color.setHex(colors[n % colors.length]!));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.visible = true;
  }

  update(dt: number): void {
    this.burstCooldown = Math.max(0,this.burstCooldown-dt);
    if (!this.mesh.visible) return;
    let alive = false;
    for (let i = 0; i < POOL; i += 1) {
      if (this.ages[i]! >= LIFETIME) continue;
      this.ages[i] = this.ages[i]! + dt;
      if (this.ages[i]! >= LIFETIME) {
        this.hide(i);
        continue;
      }
      alive = true;
      this.velocities[i * 3 + 1] = this.velocities[i * 3 + 1]! - GRAVITY * dt;
      for (let axis = 0; axis < 3; axis += 1) {
        this.positions[i * 3 + axis] = this.positions[i * 3 + axis]! + this.velocities[i * 3 + axis]! * dt;
      }
      this.positions[i * 3 + 1] = Math.max(0.03, this.positions[i * 3 + 1]!);
      this.transform.position.set(
        this.positions[i * 3]!, this.positions[i * 3 + 1]!, this.positions[i * 3 + 2]!,
      );
      this.transform.rotation.set(this.ages[i]! * this.spin[i]!, this.ages[i]! * this.spin[i]! * 0.5, 0);
      this.transform.scale.setScalar(this.sizes[i]! * (1 - (this.ages[i]! / LIFETIME) * 0.5));
      this.transform.updateMatrix();
      this.mesh.setMatrixAt(i, this.transform.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = alive;
  }

  private hide(index: number): void {
    this.transform.position.set(0, -10, 0);
    this.transform.scale.setScalar(0);
    this.transform.updateMatrix();
    this.mesh.setMatrixAt(index, this.transform.matrix);
  }
}
