import * as THREE from 'three';
import { createCarModel, type CarModel } from '../vehicle/CarModel';
import type { CarSpec } from '../vehicle/carData';

export class GaragePreview {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
  private car: CarModel;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly resizeObserver?: ResizeObserver;
  private angle = 0.7;
  private dragging = false;
  private lastX = 0;
  private frameId = 0;
  private lastFrame = performance.now();
  private disposed = false;

  constructor(private readonly host: HTMLElement, spec: CarSpec) {
    this.car = createCarModel(spec);
    this.scene.add(this.car.root);
    this.scene.add(new THREE.HemisphereLight(0xfff8ea, 0xd8cdb8, 1.6));
    const key = new THREE.DirectionalLight(0xfff3dd, 2.2);
    key.position.set(4, 7, 5);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xa8c4c2, 0.9);
    rim.position.set(-5, 3, -4);
    this.scene.add(rim);
    this.camera.position.set(0, 2.4, 7.4);
    this.camera.lookAt(0, 0.8, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.className = 'garage-canvas';
    this.host.append(this.renderer.domElement);

    this.host.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.host);
    }
    window.addEventListener('resize', this.resize);
    this.resize();
    this.frameId = requestAnimationFrame(this.frame);
  }

  setCar(spec: CarSpec): void {
    this.scene.remove(this.car.root);
    this.disposeObject(this.car.root);
    const next = createCarModel(spec);
    this.scene.add(next.root);
    this.car = next;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    this.host.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('resize', this.resize);
    this.resizeObserver?.disconnect();
    this.disposeObject(this.scene);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  private readonly frame = (now: number): void => {
    if (this.disposed) return;
    const dt = Math.min((now - this.lastFrame) / 1000, 0.1);
    this.lastFrame = now;
    if (!this.dragging) this.angle += dt * 0.35;
    this.car.root.rotation.y = this.angle;
    this.renderer.render(this.scene, this.camera);
    this.frameId = requestAnimationFrame(this.frame);
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    this.dragging = true;
    this.lastX = event.clientX;
    this.host.setPointerCapture?.(event.pointerId);
    this.host.classList.add('dragging');
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (!this.dragging) return;
    this.angle += (event.clientX - this.lastX) * 0.01;
    this.lastX = event.clientX;
  };

  private readonly onPointerUp = (): void => {
    this.dragging = false;
    this.host.classList.remove('dragging');
  };

  private readonly resize = (): void => {
    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  };

  private disposeObject(root: THREE.Object3D): void {
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      mesh.geometry?.dispose();
      const material = mesh.material;
      if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
      else material?.dispose();
    });
  }
}
