import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { KeyboardSource } from '../input/KeyboardSource';
import { createCarModel } from '../vehicle/CarModel';
import type { CarSpec } from '../vehicle/carData';
import { createVehicleState, selectDirection, stepVehicle } from '../vehicle/Vehicle';
import { createCampusWorld } from '../world/campus/CampusWorld';
import { TOUR_BOUNDS, TOUR_ROADS, TOUR_ROAD_WIDTH, TOUR_TOP_SPEED, tourRoadDistance, tourSpawn,
  withinTourBounds, overviewDistance } from '../world/campus/CampusTourData';
import { disposeScene } from '../world/disposeScene';
import { LANDMARKS, insideLandmark, type Landmark } from '../world/campus/CampusLandmarkData';
import { ENVIRONMENT_POINTS, HILLS, LAKES, CAMPUS_BLOCKS, SHORE_X, insideEnvironment, hitsTree } from '../world/campus/CampusEnvironmentData';
const TOUR_POINTS = [...LANDMARKS,...ENVIRONMENT_POINTS];
type TourPoint = Pick<Landmark,'name'|'x'|'z'|'height'|'focus'|'yaw'> & {id:string};

type View = 'overview' | 'drive';
type Pedal = 'left' | 'right' | 'gas' | 'brake';
const FIXED = 1 / 120;

// Uses the game's renderer and animation clock, but never constructs a RaceSession.
export class CampusTour {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(42, 1, 0.2, 20000);
  private readonly orbit: OrbitControls;
  private readonly car;
  private readonly marker: THREE.Mesh;
  private readonly panel = document.createElement('section');
  private readonly map = document.createElement('canvas');
  private readonly status = document.createElement('span');
  private readonly viewButton = document.createElement('button');
  private readonly driveControls = document.createElement('div');
  private readonly directionButton = document.createElement('button');
  private readonly landmarkSelect = document.createElement('select');
  private readonly held = new Map<number, Pedal>();
  private readonly driveSpec: CarSpec;
  private vehicle = this.spawn();
  private gear = 1;
  private accumulator = 0;
  private view: View = 'overview';
  private aspect = 0;
  private readonly clearInput = () => { this.held.clear(); this.keyboard.clearAll(); };

  constructor(private readonly canvas: HTMLCanvasElement, spec: CarSpec,
    private readonly keyboard: KeyboardSource, private readonly onExit: () => void) {
    this.driveSpec = { ...spec, topSpeed: TOUR_TOP_SPEED };
    this.scene.background = new THREE.Color(0xe8dfcf);
    this.scene.add(createCampusWorld());
    this.scene.add(new THREE.HemisphereLight(0xfff9ed, 0xa3b591, 2.1));
    const sun = new THREE.DirectionalLight(0xffe4c2, 2.2);
    sun.position.set(-250, 700, 400);
    this.scene.add(sun);
    this.car = createCarModel(spec);
    this.scene.add(this.car.root);
    this.marker = new THREE.Mesh(new THREE.RingGeometry(13, 18, 32),
      new THREE.MeshBasicMaterial({ color: 0xa43b48, side: THREE.DoubleSide, depthWrite: false }));
    this.marker.rotation.x = -Math.PI / 2;
    this.scene.add(this.marker);
    this.orbit = new OrbitControls(this.camera, canvas);
    this.orbit.enableDamping = true;
    this.orbit.maxPolarAngle = Math.PI / 2.35;
    this.orbit.minPolarAngle = 0.05;
    this.orbit.minDistance = 22;
    this.orbit.maxDistance = 12000;
    this.panel.className = 'campus-tour-ui';
    this.panel.setAttribute('aria-label', '珠海校区导览');
    this.buildUI();
    canvas.parentElement!.append(this.panel);
    this.fitOverview();
    this.updateCar();
    window.addEventListener('blur', this.clearInput);
    document.addEventListener('visibilitychange', this.clearInput);
  }

  private spawn() {
    const { x, z, yaw } = tourSpawn();
    return createVehicleState(x, z, yaw);
  }

  private button(label: string, action: () => void) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', action);
    return button;
  }

  private buildUI() {
    const header = document.createElement('div');
    header.className = 'campus-tour-card campus-tour-heading';
    const title = document.createElement('strong');
    title.textContent = '珠海校区 · 纸艺导览';
    const sub = document.createElement('small');
    sub.textContent = 'CAMPUS EXPLORER / 自由探索';
    header.append(title, sub, this.status);
    const actions = document.createElement('div');
    actions.className = 'campus-tour-card campus-tour-actions';
    this.viewButton.type = 'button';
    this.viewButton.addEventListener('click', () => this.switchView());
    actions.append(this.viewButton, this.button('全图', () => this.setView('overview')),
      this.button('重置车辆', () => this.reset()), this.button('退出 · Esc', this.onExit));
    const mapCard = document.createElement('div');
    mapCard.className = 'campus-tour-card campus-tour-map';
    const mapLabel = document.createElement('small');
    mapLabel.textContent = '校园路网 · 北 ↑';
    this.map.width = 320; this.map.height = 230;
    this.map.setAttribute('aria-label', '完整校园路网与车辆位置');
    this.landmarkSelect.setAttribute('aria-label', '查看校园地标');
    const placeholder = document.createElement('option');
    placeholder.value = ''; placeholder.textContent = '地标速览…'; this.landmarkSelect.append(placeholder);
    for (const l of TOUR_POINTS) {
      const option = document.createElement('option');
      option.value = l.id; option.textContent = l.name; this.landmarkSelect.append(option);
    }
    this.landmarkSelect.addEventListener('change', () => {
      const l = TOUR_POINTS.find(item => item.id === this.landmarkSelect.value);
      if (l) this.focusLandmark(l);
      this.landmarkSelect.blur();
    });
    mapCard.append(mapLabel, this.map, this.landmarkSelect);
    this.driveControls.className = 'campus-tour-card campus-tour-drive';
    for (const [label, pedal] of [['←', 'left'], ['→', 'right'], ['油门', 'gas'], ['刹车', 'brake']] as const) {
      const button = this.button(label, () => {});
      button.addEventListener('pointerdown', e => {
        e.preventDefault(); button.setPointerCapture(e.pointerId); this.held.set(e.pointerId, pedal);
      });
      const release = (e: PointerEvent) => this.held.delete(e.pointerId);
      button.addEventListener('pointerup', release);
      button.addEventListener('pointercancel', release);
      button.addEventListener('lostpointercapture', release);
      this.driveControls.append(button);
    }
    this.directionButton.type = 'button';
    this.directionButton.addEventListener('click', () => this.toggleDirection());
    this.driveControls.append(this.directionButton);
    const help = document.createElement('p');
    help.className = 'campus-tour-card campus-tour-help';
    help.textContent = '沙盘：拖动旋转 · 滚轮/双指缩放 · 右键/双指平移。C 切换视角；驾驶：WASD / 方向键，R 停稳换向，T 重置。';
    this.panel.append(header, actions, mapCard, this.driveControls, help);
    this.syncUI();
  }

  private syncUI() {
    this.viewButton.textContent = this.view === 'overview' ? '自由驾驶 · C' : '沙盘 · C';
    this.driveControls.hidden = this.view !== 'drive';
    this.directionButton.textContent = this.gear === -1 ? 'R → D' : 'D → R';
    this.status.textContent = this.view === 'overview' ? '完整校园 · 沙盘' :
      (this.gear === -1 ? 'R' : 'D') + ' · ' + Math.round(Math.abs(this.vehicle.speed) * 3.6) + ' km/h';
  }

  private fitOverview() {
    this.landmarkSelect.value = '';
    const b = TOUR_BOUNDS;
    const d = overviewDistance(this.camera.aspect);
    this.orbit.target.set(b.x, 0, b.z);
    this.camera.position.copy(this.orbit.target).add(new THREE.Vector3(0.36, 0.82, 0.45).normalize().multiplyScalar(d));
    this.orbit.maxDistance = Math.max(12000, d * 2);
    this.orbit.update();
  }

  private focusLandmark(l: TourPoint) {
    this.setView('overview');
    this.landmarkSelect.value = l.id;
    this.orbit.target.set(l.x, l.height * 0.45, l.z);
    const distance = l.focus * Math.max(1, 1 / this.camera.aspect);
    // Teaching east facade is the characteristic view; the book faces the south.
    const direction = l.id === 'teaching' ? new THREE.Vector3(0.9,0.55,0.5) : new THREE.Vector3(0.35,0.6,1);
    this.camera.position.copy(this.orbit.target).add(direction.normalize().multiplyScalar(distance));
    this.orbit.update();
  }

  private switchView() { this.setView(this.view === 'overview' ? 'drive' : 'overview'); }
  private setView(view: View) {
    this.view = view;
    this.clearInput();
    this.vehicle = { ...this.vehicle, speed: 0, lateralSpeed: 0, steering: 0, yawRate: 0 };
    this.accumulator = 0;
    this.orbit.enabled = view === 'overview';
    this.camera.fov = view === 'overview' ? 42 : 62;
    this.camera.updateProjectionMatrix();
    if (view === 'overview') this.fitOverview();
    else this.follow(0, true);
    this.marker.visible = view === 'overview';
    this.syncUI();
  }
  private toggleDirection() { this.gear = selectDirection(this.gear, this.vehicle.speed, true); this.syncUI(); }
  private reset() {
    this.vehicle = this.spawn(); this.gear = 1; this.accumulator = 0; this.clearInput();
    this.updateCar();
    if (this.view === 'drive') this.follow(0, true);
  }

  update(dt: number) {
    if (this.keyboard.consumePressed('Escape')) { this.onExit(); return; }
    if (this.keyboard.consumePressed('c')) this.switchView();
    if (this.keyboard.consumePressed('t')) this.reset();
    if (this.view === 'drive' && this.keyboard.consumePressed('r')) this.toggleDirection();
    this.keyboard.clearPressed();
    if (document.hidden) { this.accumulator = 0; return; }
    if (this.view === 'overview') { this.orbit.update(); return; }
    this.accumulator += Math.min(dt, 0.1);
    while (this.accumulator >= FIXED) {
      this.accumulator -= FIXED;
      const input = this.keyboard.update(FIXED);
      const held = [...this.held.values()];
      if (held.length) {
        input.steer = Number(held.includes('right')) - Number(held.includes('left'));
        input.throttle = Number(held.includes('gas'));
        input.brake = Number(held.includes('brake'));
      }
      const next = stepVehicle(this.vehicle, input, this.driveSpec, FIXED,
        { lateralOffset: tourRoadDistance(this.vehicle.x, this.vehicle.z), halfWidth: TOUR_ROAD_WIDTH * 0.44,
          gear: this.gear === -1 ? -1 : undefined });
      this.vehicle = withinTourBounds(next.x, next.z) && !insideLandmark(next.x, next.z, 1.7) && !insideEnvironment(next.x,next.z,1.7) && !hitsTree(next.x,next.z,1.2) ? next :
        { ...this.vehicle, speed: 0, lateralSpeed: 0, yawRate: 0 };
    }
    this.updateCar();
    this.follow(dt);
    this.syncUI();
  }

  private updateCar() {
    const v = this.vehicle;
    this.car.root.position.set(v.x, 0.03, v.z);
    this.car.root.rotation.y = v.yaw;
    this.marker.position.set(v.x, 0.12, v.z);
  }
  private follow(dt: number, snap = false) {
    const v = this.vehicle;
    const back = new THREE.Vector3(Math.sin(v.yaw), 0, Math.cos(v.yaw));
    const target = new THREE.Vector3(v.x, 2, v.z);
    const position = target.clone().addScaledVector(back, 11).add(new THREE.Vector3(0, 4.5, 0));
    this.camera.position.lerp(position, snap ? 1 : 1 - Math.exp(-7 * dt));
    this.camera.lookAt(target.addScaledVector(back, -7));
  }

  private drawMap() {
    const ctx = this.map.getContext('2d');
    if (!ctx) return;
    const b = TOUR_BOUNDS;
    const w = this.map.width, h = this.map.height;
    const s = Math.min((w - 12) / b.width, (h - 12) / b.depth);
    const x = (v: number) => w / 2 + (v - b.x) * s;
    const z = (v: number) => h / 2 + (v - b.z) * s;
    ctx.fillStyle = '#e8e6d5'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle='#78b4c5'; ctx.fillRect(x(SHORE_X),z(b.minZ),x(b.maxX)-x(SHORE_X),z(b.maxZ)-z(b.minZ));
    for(const p of [...HILLS,...LAKES]){
      ctx.fillStyle=p.height?'#86a36f':'#78b4c5';ctx.beginPath();ctx.ellipse(x(p.x),z(p.z),p.rx*s,p.rz*s,0,0,Math.PI*2);ctx.fill();
    }
    ctx.fillStyle='#b65543';
    for(const p of CAMPUS_BLOCKS)ctx.fillRect(x(p.x)-p.width*s/2,z(p.z)-p.depth*s/2,p.width*s,p.depth*s);
    ctx.strokeStyle = '#777e72'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const road of TOUR_ROADS) {
      ctx.beginPath();
      road.forEach(([a, c], i) => i ? ctx.lineTo(x(a), z(c)) : ctx.moveTo(x(a), z(c)));
      ctx.stroke();
    }
    ctx.fillStyle = '#496c66';
    for (const l of LANDMARKS) {
      ctx.beginPath(); ctx.arc(x(l.x),z(l.z),3,0,Math.PI*2); ctx.fill();
    }
    ctx.save(); ctx.translate(x(this.vehicle.x), z(this.vehicle.z)); ctx.rotate(-this.vehicle.yaw);
    ctx.fillStyle = '#a43b48'; ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(4, 5); ctx.lineTo(-4, 5);
    ctx.closePath(); ctx.fill(); ctx.restore();
  }

  render(renderer: THREE.WebGLRenderer) {
    const aspect = Math.max(0.1, this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight));
    if (Math.abs(aspect - this.aspect) > 0.001) {
      this.aspect = aspect;
      this.camera.aspect = aspect; this.camera.updateProjectionMatrix();
      if (this.view === 'overview') this.fitOverview();
    }
    this.drawMap();
    renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.clearInput();
    this.orbit.dispose();
    window.removeEventListener('blur', this.clearInput);
    document.removeEventListener('visibilitychange', this.clearInput);
    this.panel.remove();
    disposeScene(this.scene);
  }
}
