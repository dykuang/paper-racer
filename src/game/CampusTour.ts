import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { KeyboardSource } from '../input/KeyboardSource';
import { createCarModel } from '../vehicle/CarModel';
import type { CarSpec } from '../vehicle/carData';
import { createVehicleState, selectDirection } from '../vehicle/Vehicle';
import { createCampusWorld } from '../world/campus/CampusWorld';
import { TOUR_BOUNDS, TOUR_ROADS, tourSpawn, overviewDistance, ROUNDABOUT, TOUR_ROAD_LABELS, TEACH_CROSS_X, TEACH_CROSS_Z, crossRoadName, tourRoadDistance } from '../world/campus/CampusTourData';
import { disposeScene } from '../world/disposeScene';
import { LANDMARKS, type Landmark } from '../world/campus/CampusLandmarkData';
import { ENVIRONMENT_POINTS, HILLS, LAKES, CAMPUS_BLOCKS, SHORE_X } from '../world/campus/CampusEnvironmentData';
import { advanceTour, interpolateTour, TOUR_FIXED } from '../world/campus/CampusDrive';
import { CampusReveal, CampusVisibility, createTourShadows } from '../world/campus/CampusVisuals';
import { CampusLens } from '../world/campus/CampusLens';
import { introPose,INTRO_DURATION } from '../world/campus/CampusIntro';
import type { ShadowQuality } from '../world/PaperLighting';
const TOUR_POINTS = [...LANDMARKS,...ENVIRONMENT_POINTS];
type TourPoint = Pick<Landmark,'name'|'x'|'z'|'height'|'focus'|'yaw'> & {id:string};

type View = 'overview' | 'drive';
type Pedal = 'left' | 'right' | 'gas' | 'brake';
const FIXED = TOUR_FIXED;

// Uses the game's renderer and animation clock, but never constructs a RaceSession.
export class CampusTour {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(35, 1, 0.2, 20000);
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
  private previous = this.vehicle;
  private visual = this.vehicle;
  private readonly reveal: CampusReveal;
  private readonly visibility: CampusVisibility;
  private readonly lens = new CampusLens();
  private readonly carShadow: THREE.Mesh;
  private readonly mapBase = document.createElement('canvas');
  private mapElapsed = 1;
  private uiElapsed = 1;
  private lensEnabled = true;
  private readonly lensButton = document.createElement('button');
  private readonly look = new THREE.Vector3();
  private readonly desiredLook = new THREE.Vector3();
  private readonly desiredCamera = new THREE.Vector3();
  private touchSteer=0;
  private touchGas=0;
  private touchBrake=0;
  private gear = 1;
  private accumulator = 0;
  private view: View = 'overview';
  private aspect = 0;
  private introTime:number|null=null;
  private readonly clearInput = () => { this.held.clear(); this.keyboard.clearAll(); this.touchSteer=this.touchGas=this.touchBrake=0; };

  constructor(private readonly canvas: HTMLCanvasElement, spec: CarSpec,
    private readonly keyboard: KeyboardSource, private readonly onExit: () => void,
    private readonly reducedMotion=false, quality:ShadowQuality='medium') {
    this.driveSpec = spec;
    this.lensEnabled=!reducedMotion&&quality!=='low';
    this.scene.background = new THREE.Color(0xe8dfcf);
    const world=createCampusWorld();
    this.scene.add(world);
    this.visibility=new CampusVisibility(world);
    this.reveal=new CampusReveal(world);
    const shadows=createTourShadows(quality);
    this.carShadow=shadows.car;this.scene.add(shadows.group,this.carShadow);
    this.scene.add(new THREE.HemisphereLight(0xfff3dc, 0xb2b497, 1.25));
    const sun = new THREE.DirectionalLight(0xffdfb8, 1.85);
    sun.position.set(-450, 600, 340);
    const fill=new THREE.DirectionalLight(0xf1e4ce,.48);
    fill.position.set(250,250,450);
    this.scene.add(sun,fill);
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
    this.drawMapBase();
    if(!reducedMotion)this.startIntro();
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
    this.lensButton.type='button';
    this.lensButton.addEventListener('click',()=>{this.lensEnabled=!this.lensEnabled;this.syncUI();});
    const replay=this.button('纸艺展开',()=>{this.setView('overview');if(!this.reducedMotion)this.startIntro();});
    replay.disabled=this.reducedMotion;
    actions.append(this.viewButton, this.button('全图', () => this.setView('overview')),this.lensButton,replay,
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
    this.lensButton.textContent=this.lensEnabled?'微缩景深 开':'微缩景深 关';
    this.lensButton.disabled=this.view==='drive';
    const status=this.view === 'overview' ? '完整校园 · 沙盘' :
      (this.gear === -1 ? 'R' : 'D') + ' · ' + Math.round(Math.abs(this.vehicle.speed) * 3.6) + ' km/h' +
      (Math.abs(this.vehicle.x-TEACH_CROSS_X)<520 && Math.abs(this.vehicle.z-TEACH_CROSS_Z)<135 && tourRoadDistance(this.vehicle.x,this.vehicle.z)<7 ? ' · '+crossRoadName(this.vehicle.x):'');
    if(this.status.textContent!==status)this.status.textContent=status;
  }

  private fitOverview() {
    this.landmarkSelect.value = '';
    const b = TOUR_BOUNDS;
    const d = overviewDistance(this.camera.aspect,this.camera.fov);
    this.orbit.target.set(b.x, 0, b.z);
    this.camera.position.copy(this.orbit.target).add(new THREE.Vector3(0.36, 0.82, 0.45).normalize().multiplyScalar(d));
    this.orbit.maxDistance = Math.max(12000, d * 2);
    this.orbit.update();
  }

  private startIntro(){
    this.introTime=0;this.orbit.enabled=false;this.reveal.replay();this.applyIntro();
  }
  private applyIntro(){
    const pose=introPose(this.introTime??0,this.camera.aspect,this.camera.fov);
    this.orbit.target.copy(pose.target);this.camera.position.copy(pose.position);this.camera.lookAt(pose.target);
    this.orbit.maxDistance=Math.max(12000,overviewDistance(this.camera.aspect,this.camera.fov)*2);
  }
  private focusLandmark(l: TourPoint) {
    this.setView('overview');
    this.landmarkSelect.value = l.id;
    this.orbit.target.set(l.x, l.height * 0.45, l.z);
    const distance = l.focus * Math.max(1, 1 / this.camera.aspect)*1.18;
    // Teaching east facade is the characteristic view; the book faces the south.
    const direction = l.id === 'teaching' ? new THREE.Vector3(0.9,0.55,0.5) : new THREE.Vector3(0.35,0.6,1);
    this.camera.position.copy(this.orbit.target).add(direction.normalize().multiplyScalar(distance));
    this.orbit.update();
  }

  private switchView() { this.setView(this.view === 'overview' ? 'drive' : 'overview'); }
  private setView(view: View) {
    this.view = view;
    this.introTime=null;
    this.reveal.finish();
    this.scene.fog=view==='drive'?new THREE.Fog(0xe8dfcf,130,225):null;
    this.clearInput();
    this.vehicle = { ...this.vehicle, speed: 0, lateralSpeed: 0, steering: 0, yawRate: 0 };
    this.previous=this.visual=this.vehicle;
    this.accumulator = 0;
    this.orbit.enabled = view === 'overview';
    this.camera.fov = view === 'overview' ? 35 : 62;
    this.camera.updateProjectionMatrix();
    if (view === 'overview') this.fitOverview();
    else this.follow(0, true);
    this.marker.visible = view === 'overview';
    this.mapElapsed=1;this.updateCar();this.syncUI();
  }
  private toggleDirection() { this.gear = selectDirection(this.gear, this.vehicle.speed, true); this.syncUI(); }
  private reset() {
    this.vehicle = this.spawn(); this.previous=this.visual=this.vehicle; this.gear = 1; this.accumulator = 0; this.clearInput();
    this.updateCar();this.mapElapsed=1;
    if (this.view === 'drive') this.follow(0, true);
  }

  update(dt: number) {
    if (this.keyboard.consumePressed('Escape')) { this.onExit(); return; }
    if (this.keyboard.consumePressed('c')) this.switchView();
    if (this.keyboard.consumePressed('t')) this.reset();
    if (this.view === 'drive' && this.keyboard.consumePressed('r')) this.toggleDirection();
    this.keyboard.clearPressed();
    if (document.hidden) { this.accumulator = 0; this.previous=this.visual=this.vehicle;return; }
    if (this.view === 'overview') {
      if(this.introTime!==null){
        this.introTime=Math.min(INTRO_DURATION,this.introTime+Math.min(dt,.1));
        this.reveal.update(Math.min(dt,.1));this.applyIntro();
        if(this.introTime>=INTRO_DURATION){this.introTime=null;this.reveal.finish();this.orbit.enabled=true;this.orbit.update();}
      }else this.orbit.update();
      return;
    }
    const elapsed=Math.min(dt,.1);
    const keyboard=this.keyboard.update(elapsed);
    const held=[...this.held.values()];
    const mix=1-Math.exp(-12*elapsed);
    this.touchSteer+=(Number(held.includes('right'))-Number(held.includes('left'))-this.touchSteer)*mix;
    this.touchGas+=(Number(held.includes('gas'))-this.touchGas)*mix;
    this.touchBrake+=(Number(held.includes('brake'))-this.touchBrake)*mix;
    const input={...keyboard,steer:Math.abs(this.touchSteer)>Math.abs(keyboard.steer)?this.touchSteer:keyboard.steer,
      throttle:Math.max(keyboard.throttle,this.touchGas),brake:Math.max(keyboard.brake,this.touchBrake)};
    this.accumulator=Math.min(this.accumulator+elapsed,FIXED*12);
    let guard=0;
    while(this.accumulator>=FIXED&&guard++<12){
      this.previous=this.vehicle;
      this.vehicle=advanceTour(this.vehicle,input,this.driveSpec,this.gear,FIXED);
      this.accumulator-=FIXED;
    }
    this.visual=interpolateTour(this.previous,this.vehicle,this.accumulator/FIXED);
    this.updateCar(elapsed);
    this.follow(elapsed);
    this.uiElapsed+=elapsed;
    if(this.uiElapsed>=.10){this.uiElapsed=0;this.syncUI();}
    this.mapElapsed+=elapsed;
  }

  private updateCar(dt=0) {
    const v=this.visual;
    this.car.root.position.set(v.x,.03,v.z);
    this.car.root.rotation.y=v.yaw;
    for(const wheel of this.car.wheels)wheel.rotation.x+=v.speed*dt/.34;
    for(const wheel of this.car.frontWheels)wheel.rotation.y=-v.steering*.35;
    this.marker.position.set(v.x,.12,v.z);
    this.carShadow.position.set(v.x,.023,v.z);
    this.carShadow.rotation.set(-Math.PI/2,0,v.yaw);
  }
  private follow(dt: number, snap = false) {
    const v=this.visual,s=Math.sin(v.yaw),c=Math.cos(v.yaw);
    this.desiredCamera.set(v.x+s*7.6,3.1,v.z+c*7.6);
    this.desiredLook.set(v.x-s*6,1.3,v.z-c*6);
    const alpha=snap?1:1-Math.exp(-10*dt);
    this.camera.position.lerp(this.desiredCamera,alpha);
    this.look.lerp(this.desiredLook,snap?1:1-Math.exp(-12*dt));
    this.camera.lookAt(this.look);
  }

  private drawMapBase() {
    this.mapBase.width=this.map.width;this.mapBase.height=this.map.height;
    const ctx = this.mapBase.getContext('2d');
    if (!ctx) return;
    const b = TOUR_BOUNDS;
    const w = this.map.width, h = this.map.height;
    const s = Math.min((w - 12) / b.width, (h - 12) / b.depth);
    const x = (v: number) => w / 2 + (v - b.x) * s;
    const z = (v: number) => h / 2 + (v - b.z) * s;
    ctx.fillStyle = '#e8e6d5'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle='#78b4c5'; ctx.fillRect(x(SHORE_X),z(b.minZ),x(b.maxX)-x(SHORE_X),z(b.maxZ)-z(b.minZ));
    for(const p of [...HILLS,...LAKES]){
      ctx.fillStyle=p.height?'#86a36f':'#78b4c5';ctx.beginPath();
      if(p.outline){p.outline.forEach(([a,c],i)=>i?ctx.lineTo(x(a),z(c)):ctx.moveTo(x(a),z(c)));ctx.closePath();}
      else ctx.ellipse(x(p.x),z(p.z),p.rx*s,p.rz*s,0,0,Math.PI*2);ctx.fill();
    }
    ctx.fillStyle='#b65543';
    for(const p of CAMPUS_BLOCKS){
      ctx.save();ctx.fillStyle=p.kind==='sports'||p.kind==='court'||p.kind==='tennis'?'#5e8a76':p.kind==='pool'?'#78b4c5':p.kind==='music'?'#f0ece2':'#b65543';ctx.translate(x(p.x),z(p.z));ctx.rotate(-p.yaw);
      if(p.kind==='haiqin'&&p.id.endsWith('-6')){
        ctx.beginPath();for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4,xx=Math.cos(a)*p.width*s*.27,zz=Math.sin(a)*p.depth*s*.48;i?ctx.lineTo(xx,zz):ctx.moveTo(xx,zz);}ctx.closePath();ctx.fill();
        for(const side of [-1,1])ctx.fillRect((side*.37-.115)*p.width*s,-p.depth*s*.41,p.width*s*.23,p.depth*s*.82);
      }else if(p.kind==='music'){ctx.beginPath();ctx.ellipse(0,0,p.width*s/2,p.depth*s/2,0,0,Math.PI*2);ctx.fill();}
      else ctx.fillRect(-p.width*s/2,-p.depth*s/2,p.width*s,p.depth*s);
      ctx.restore();
    }
    ctx.strokeStyle = '#777e72'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const road of TOUR_ROADS) {
      ctx.beginPath();
      road.forEach(([a, c], i) => i ? ctx.lineTo(x(a), z(c)) : ctx.moveTo(x(a), z(c)));
      ctx.stroke();
    }
    ctx.fillStyle='#78955e';ctx.beginPath();ctx.arc(x(ROUNDABOUT.x),z(ROUNDABOUT.z),Math.max(1.5,ROUNDABOUT.island*s),0,Math.PI*2);ctx.fill();
    ctx.fillStyle = '#496c66';
    for (const l of LANDMARKS) {
      ctx.beginPath(); ctx.arc(x(l.x),z(l.z),3,0,Math.PI*2); ctx.fill();
    }
    ctx.font='10px sans-serif';ctx.textAlign='center';ctx.textBaseline='bottom';ctx.strokeStyle='#f7f0df';ctx.lineWidth=3;ctx.fillStyle='#465448';
    for(const label of TOUR_ROAD_LABELS){ctx.strokeText(label.name,x(label.x),z(label.z)-3);ctx.fillText(label.name,x(label.x),z(label.z)-3);}
    this.drawMap();
  }
  private drawMap(){
    const ctx=this.map.getContext('2d');if(!ctx)return;
    const b=TOUR_BOUNDS,w=this.map.width,h=this.map.height,s=Math.min((w-12)/b.width,(h-12)/b.depth);
    ctx.drawImage(this.mapBase,0,0);
    ctx.save();ctx.translate(w/2+(this.visual.x-b.x)*s,h/2+(this.visual.z-b.z)*s);ctx.rotate(-this.visual.yaw);
    ctx.fillStyle = '#a43b48'; ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(4, 5); ctx.lineTo(-4, 5);
    ctx.closePath(); ctx.fill(); ctx.restore();
  }

  render(renderer: THREE.WebGLRenderer) {
    const aspect = Math.max(0.1, this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight));
    if (Math.abs(aspect - this.aspect) > 0.001) {
      this.aspect = aspect;
      this.camera.aspect = aspect; this.camera.updateProjectionMatrix();
      if (this.view === 'overview') {if(this.introTime!==null)this.applyIntro();else this.fitOverview();}
    }
    if(this.mapElapsed>=.067){this.mapElapsed=0;this.drawMap();}
    this.visibility.update(this.view==='drive',this.camera.position);
    if(this.view==='overview'&&this.lensEnabled&&this.introTime===null)this.lens.render(renderer,this.scene,this.camera,this.orbit.target);
    else renderer.render(this.scene,this.camera);
  }

  dispose() {
    this.clearInput();
    this.orbit.dispose();
    window.removeEventListener('blur', this.clearInput);
    document.removeEventListener('visibilitychange', this.clearInput);
    this.panel.remove();
    this.lens.dispose();
    disposeScene(this.scene);
  }
}
