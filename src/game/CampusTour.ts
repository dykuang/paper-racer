import {LAKE_BRIDGE,DRAGON_BOATS} from '../world/campus/CampusLakeFeatures';
import {chapterForPose,directorPose,shotKind} from '../world/campus/CampusDirector';
import {CAMPUS_DETAIL,CampusQualityGovernor} from '../world/campus/CampusQuality';
import {CampusAtmosphere,campusLight} from '../world/campus/CampusAtmosphere';
import {DEFAULT_CAMPUS_CONDITIONS,WEATHER_LABELS,SEASON_LABELS,TIME_LABELS,campusConditionLabel,type CampusConditions} from '../world/campus/CampusConditions';
import type { CampusStyleId } from '../world/campus/styles/CampusStyle';
import * as THREE from 'three';
import {campusGroundHeight,campusPitch,avenueRise} from '../world/campus/CampusGround';
import {MAIN_LAKE,MAIN_LAKE_WATER_Y} from '../world/campus/CampusEnvironmentData';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { KeyboardSource } from '../input/KeyboardSource';
import { createCarModel } from '../vehicle/CarModel';
import type { CarSpec } from '../vehicle/carData';
import { createVehicleState, selectDirection } from '../vehicle/Vehicle';
import {createCampusStyle,type CampusStyleRuntime} from '../world/campus/styles/StyleRuntime';
import { TOUR_BOUNDS, TOUR_ROADS, tourSpawn, overviewDistance, ROUNDABOUT, TOUR_ROAD_LABELS, TEACH_CROSS_X, TEACH_CROSS_Z, crossRoadName, tourRoadDistance } from '../world/campus/CampusTourData';
import { disposeScene } from '../world/disposeScene';
import { LANDMARKS, type Landmark } from '../world/campus/CampusLandmarkData';
import { ENVIRONMENT_POINTS, HILLS, LAKES, CAMPUS_BLOCKS, OPEN_SPACES, BASKETBALL_TERRACE, HANLIN_TREES, SHORE_X } from '../world/campus/CampusEnvironmentData';
import { advanceTour, interpolateTour, TOUR_FIXED } from '../world/campus/CampusDrive';
import { createTourShadows } from '../world/campus/CampusVisuals';
import { CampusLens } from '../world/campus/CampusLens';
import { introPose,INTRO_DURATION } from '../world/campus/CampusIntro';
import type { ShadowQuality } from '../world/PaperLighting';
import { CampusAutoDriver, AUTO_GRAPH, AUTO_SPEEDS, canJoinTour, planLandmarkRoute } from '../world/campus/CampusAutoRoute';
import { CampusLife } from '../world/campus/CampusLife';
import { CampusStory, CampusAmbience, guideText, loadStamps, saveStamps, GUIDE_POINTS } from '../world/campus/CampusStory';
import { CampusExhibit,discoveryFor,DISCOVERIES,loadDiscoveries,saveDiscoveries,canExplore,exhibitPosition } from '../world/campus/CampusExplore';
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
  private auto?:CampusAutoDriver;
  private storyCamera=false;
  private director=true;
  private readonly directorButton=document.createElement('button');
  private readonly chapterLabel=document.createElement('small');
  private readonly governor:CampusQualityGovernor;
  private readonly qualityButton=document.createElement('button');
  private adaptive=false;
  private detailQuality:ShadowQuality;
  private readonly focusPoint=new THREE.Vector3();
  private readonly renderStats=new THREE.Vector2();
  private frameSerial=0;
  private readonly performanceDiagnostics=new URLSearchParams(location.search).get('debug')==='performance';
  private readonly story:CampusStory;
  private readonly life:CampusLife;
  private readonly lifeButton=document.createElement('button');
  private lifeEnabled=true;
  private readonly ambience=new CampusAmbience();
  private readonly autoButton=document.createElement('button');
  private readonly pauseButton=document.createElement('button');
  private readonly cameraButton=document.createElement('button');
  private readonly rateButton=document.createElement('button');
  private readonly audioButton=document.createElement('button');
  private readonly storyCard=document.createElement('section');
  private readonly storyTitle=document.createElement('strong');
  private readonly storyText=document.createElement('p');
  private readonly storyProgress=document.createElement('progress');
  private readonly collectionButton=document.createElement('button');
  private readonly collection=document.createElement('div');
  private stamps=new Set<string>();
  private activePoint?:TourPoint;
  private photoPending=false;
  private navigation?:TourPoint;
  private readonly navigateButton=document.createElement('button');
  private readonly discoveryBox=document.createElement('div');
  private discoveries=new Set<string>();
  private readonly exhibit:CampusExhibit;
  private exhibitId?:string;
  private readonly photoTools=document.createElement('div');
  private photoMode=false;
  private photoPrevious:View='overview';
  private photoLens=true;
  private readonly sun=new THREE.DirectionalLight(0xffdfb8,1.85);
  private readonly hemisphere=new THREE.HemisphereLight(0xfff3dc,0xb2b497,1.25);
  private readonly fill=new THREE.DirectionalLight(0xf1e4ce,.48);
  private readonly atmosphere:CampusAtmosphere;
  private atmosphereDt=0;
  private conditions:CampusConditions;
  private readonly conditionLabel=document.createElement('small');
  private lightPreset=0;
  private message='';
  private messageTime=0;
  private vehicle = this.spawn();
  private previous = this.vehicle;
  private visual = this.vehicle;
  private readonly style:CampusStyleRuntime;
  private readonly styleDiagnostics=new URLSearchParams(location.search).get('debug')==='storybook';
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
    private readonly reducedMotion=false, quality:ShadowQuality='medium', style:CampusStyleId='classic',conditions:CampusConditions=DEFAULT_CAMPUS_CONDITIONS,private readonly onConditions:(c:CampusConditions)=>void=()=>{}) {
    this.conditions={...conditions};this.detailQuality=quality;this.governor=new CampusQualityGovernor(quality);
    this.driveSpec = spec;
    this.lensEnabled=!reducedMotion&&quality!=='low';
    this.scene.background = new THREE.Color(0xe8dfcf);
    this.style=createCampusStyle(style,reducedMotion,quality,conditions.season);
    this.scene.add(this.style.world);
    this.story=new CampusStory(reducedMotion);this.scene.add(this.story.group);
    this.exhibit=new CampusExhibit(reducedMotion);this.scene.add(this.exhibit.group);
    try{this.discoveries=loadDiscoveries(localStorage);}catch{}
    this.life=new CampusLife(reducedMotion,this.style.local);this.scene.add(this.life.group);
    try{this.stamps=loadStamps(localStorage);}catch{/* storage may be unavailable */}
    const shadows=createTourShadows(this.style.local?'low':quality);
    this.carShadow=shadows.car;this.scene.add(shadows.group,this.carShadow);
    this.scene.add(this.hemisphere);
    const sun = this.sun;
    sun.position.set(-450, 600, 340);
    const fill=this.fill;
    fill.position.set(250,250,450);
    this.scene.add(sun,fill);
    this.car = createCarModel(spec);
    this.scene.add(this.car.root);
    this.atmosphere=new CampusAtmosphere(quality,reducedMotion,this.style.local);this.scene.add(this.atmosphere.root);this.applyConditions();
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
    this.panel.dataset.campusStyle=style;
    this.panel.setAttribute('aria-label', '珠海校区导览');
    this.buildUI();
    canvas.parentElement!.append(this.panel);
    this.fitOverview();
    this.updateCar();
    this.drawMapBase();
    if(!reducedMotion&&!this.style.local)this.startIntro();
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
    title.textContent = this.style.local?'珠海校区 · 立体折纸故事书':'珠海校区 · 纸艺导览';
    const sub = document.createElement('small');
    sub.textContent = 'CAMPUS EXPLORER / 自由探索';
    header.append(title, sub, this.status,this.conditionLabel);
    const actions = document.createElement('div');
    actions.className = 'campus-tour-card campus-tour-actions';
    this.viewButton.type = 'button';
    this.viewButton.addEventListener('click', () => this.switchView());
    this.lensButton.type='button';
    this.lensButton.addEventListener('click',()=>{this.lensEnabled=!this.lensEnabled;this.syncUI();});
    const replay=this.button(this.style.local?'重播纸艺展开':'纸艺展开',()=>{if(this.style.local){this.style.replay();this.life.invalidate();if(this.view!=='drive')this.setView('drive');}else{this.setView('overview');if(!this.reducedMotion)this.startIntro();}});
    replay.disabled=this.reducedMotion&&!this.style.local;
    for(const b of [this.autoButton,this.pauseButton,this.cameraButton,this.rateButton,this.audioButton,this.collectionButton])b.type='button';
    this.autoButton.addEventListener('click',()=>this.toggleAuto());
    this.pauseButton.addEventListener('click',()=>this.toggleAutoPause());
    this.cameraButton.addEventListener('click',()=>this.toggleStoryCamera());
    this.directorButton.type='button';this.directorButton.addEventListener('click',()=>{this.director=!this.director;this.syncUI();});
    this.qualityButton.type='button';this.qualityButton.addEventListener('click',()=>{this.adaptive=!this.adaptive;this.governor.reset();this.detailQuality=this.governor.quality;this.style.setQuality(this.detailQuality);this.life.invalidate();this.syncUI();});
    this.rateButton.addEventListener('click',()=>{if(this.auto){this.auto.rate=AUTO_SPEEDS[(AUTO_SPEEDS.indexOf(this.auto.rate as 1|2|3)+1)%AUTO_SPEEDS.length]!;this.syncUI();}});
    this.audioButton.addEventListener('click',()=>{void this.ambience.toggle().then(()=>{this.ambience.setActive(!document.hidden);this.syncUI();});});
    this.collectionButton.addEventListener('click',()=>{this.collection.hidden=!this.collection.hidden;this.refreshCollection();});
    this.lifeButton.type='button';this.lifeButton.addEventListener('click',()=>{this.lifeEnabled=!this.lifeEnabled;this.life.setVisible(this.lifeEnabled);this.syncUI();});
    const photo=this.button('摄影模式',()=>this.enterPhoto());
    const quickPhoto=this.button('纸艺明信片',()=>{this.photoPending=true;});
    const conditionsPanel=document.createElement('div');conditionsPanel.className='campus-condition-panel';conditionsPanel.hidden=true;
    const toggleConditions=this.button('天气 / 四季',()=>{conditionsPanel.hidden=!conditionsPanel.hidden;toggleConditions.setAttribute('aria-expanded',String(!conditionsPanel.hidden));});toggleConditions.setAttribute('aria-expanded','false');
    for(const [key,label,options] of [['weather','天气',WEATHER_LABELS],['season','季节',SEASON_LABELS],['time','时段',TIME_LABELS]] as const){
      const field=document.createElement('label');field.textContent=label;const select=document.createElement('select');select.setAttribute('aria-label',label);
      for(const [value,name] of Object.entries(options)){const opt=document.createElement('option');opt.value=value;opt.textContent=name;select.append(opt);}
      select.value=this.conditions[key];select.addEventListener('change',()=>{Object.assign(this.conditions,{[key]:select.value});this.applyConditions();this.onConditions({...this.conditions});select.blur();});field.append(select);conditionsPanel.append(field);
    }
    conditionsPanel.append(this.button('完成',()=>{conditionsPanel.hidden=true;toggleConditions.setAttribute('aria-expanded','false');}));
    actions.append(this.viewButton, this.button('全图', () => this.setView('overview')),this.autoButton,this.pauseButton,this.cameraButton,this.directorButton,this.rateButton,this.lensButton,this.qualityButton,replay,this.audioButton,this.lifeButton,photo,quickPhoto,this.collectionButton,toggleConditions,
      this.button('重置车辆', () => this.reset()), this.button('退出 · Esc', this.onExit));
    const mapCard = document.createElement('div');
    mapCard.className = 'campus-tour-card campus-tour-map';
    const mapLabel = document.createElement('small');
    mapLabel.textContent = '校园路网 · 北 ↑';
    this.map.width = 560; this.map.height = 400;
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
    this.navigateButton.type='button';this.navigateButton.textContent='导航至所选地标';this.navigateButton.addEventListener('click',()=>this.navigate());
    const mapHeader=document.createElement('div');mapHeader.className='campus-map-header';
    const collapse=this.button('收起地图',()=>{const hidden=!this.map.hidden;this.map.hidden=hidden;collapse.textContent=hidden?'展开地图':'收起地图';collapse.setAttribute('aria-expanded',String(!hidden));});
    collapse.setAttribute('aria-expanded','true');mapHeader.append(mapLabel,collapse);
    const navigation=document.createElement('div');navigation.className='campus-map-navigation';navigation.append(this.landmarkSelect,this.navigateButton);
    mapCard.append(mapHeader,this.map,navigation);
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
    this.directionButton.addEventListener('click', () => {this.stopAuto();this.toggleDirection();});
    this.driveControls.append(this.directionButton);
    const help = document.createElement('p');
    help.className = 'campus-tour-card campus-tour-help';
    help.textContent = '沙盘：拖动旋转、滚轮/双指缩放。P 暂停/继续，V 斜俯视/追尾，C 切换沙盘。WASD/方向键接管，R 停稳换向，T 重置。';
    this.storyCard.className='campus-tour-card campus-story-card';
    this.storyCard.setAttribute('aria-label','校园故事');
    this.storyTitle.textContent='立体纸艺故事书';
    this.storyText.textContent='选择自动导览，让纸车沿全部可达道路行进。也可以手动驾驶、选择地标和收集印章。';
    this.storyProgress.max=1;this.storyProgress.value=0;this.storyProgress.hidden=true;
    this.storyProgress.setAttribute('aria-label','道路覆盖进度');
    this.collection.className='campus-story-collection';this.collection.hidden=true;
    this.discoveryBox.className='campus-discovery';this.discoveryBox.hidden=true;
    this.chapterLabel.className='campus-chapter-label';this.chapterLabel.hidden=true;
    this.storyCard.append(this.chapterLabel,this.storyTitle,this.storyText,this.storyProgress,this.discoveryBox,this.collection);
    this.photoTools.className='campus-tour-card campus-photo-tools';this.photoTools.hidden=true;
    const fov=document.createElement('input');fov.type='range';fov.min='20';fov.max='75';fov.value='35';fov.setAttribute('aria-label','摄影视野角');
    fov.addEventListener('input',()=>{this.camera.fov=Number(fov.value);this.camera.updateProjectionMatrix();});
    const lens=this.button('切换景深',()=>{this.lensEnabled=!this.lensEnabled;});
    const lighting=this.button('光照：暖昼',()=>{this.lightPreset=(this.lightPreset+1)%3;this.applyPhotoLight();lighting.textContent='光照：'+['暖昼','清晨','夕照'][this.lightPreset];});
    const label=document.createElement('label');label.textContent='焦距 ';label.append(fov);
    this.photoTools.append(label,lens,lighting,this.button('导出明信片',()=>{this.photoPending=true;}),this.button('退出摄影 · Esc',()=>this.leavePhoto()));
    this.panel.append(header, actions, conditionsPanel,mapCard, this.driveControls, this.storyCard, help,this.photoTools);
    this.syncUI();
  }

  private syncUI() {
    this.viewButton.textContent = this.view === 'overview' ? (this.auto&&!this.auto.completed?'返回导览 · C':'自由驾驶 · C') : '沙盘 · C';
    this.driveControls.hidden = this.view !== 'drive';
    this.directionButton.textContent = this.gear === -1 ? 'R → D' : 'D → R';
    this.lensButton.textContent=this.lensEnabled?'微缩景深 开':'微缩景深 关';
    this.lensButton.disabled=this.detailQuality==='low'||(this.view==='drive'&&!this.storyCamera);
    this.directorButton.hidden=this.view!=='drive'||!this.storyCamera;this.directorButton.textContent=this.director?'地标镜头 开':'地标镜头 关';
    this.qualityButton.textContent='自适应画质 '+(this.adaptive?'开':'关')+' · '+({low:'低',medium:'中',high:'高'}[this.detailQuality]);
    const auto=this.auto,active=Boolean(auto&&!auto.completed&&!auto.blocked);
    this.autoButton.textContent=active?'手动接管':auto?.completed?'再次自动导览':'自动导览';
    this.pauseButton.textContent=auto?.paused?'继续 · P':'暂停 · P';
    this.pauseButton.hidden=!active;
    this.cameraButton.hidden=this.view==='overview';
    this.cameraButton.textContent=this.storyCamera?'追尾 · V':'45° 故事视角 · V';
    this.rateButton.hidden=!active;this.rateButton.textContent=(auto?.rate??1)+'× 导览';
    this.lifeButton.textContent=this.lifeEnabled?'校园生活 开':'校园生活 关';
    this.audioButton.textContent=this.ambience.enabled?'环境音 开':'环境音 关';
    this.collectionButton.textContent='印章 '+this.stamps.size+'/'+GUIDE_POINTS.length;
    this.navigateButton.disabled=!this.activePoint;
    this.storyProgress.setAttribute('aria-label',this.navigation?'目的地导航进度':'道路覆盖进度');
    this.storyProgress.hidden=!auto;this.storyProgress.value=this.navigation&&auto?(auto.completed?1:auto.plan.length?Math.min(1,auto.distance/auto.plan.length):0):auto?.progress??0;
    const navStatus=this.navigation&&auto?(auto.blocked?'导航遇到阻挡':auto.completed?'已到达 '+this.navigation.name:(auto.paused?'导航暂停：':'导航至 ')+this.navigation.name+' · '+Math.ceil(Math.max(0,auto.plan.length-auto.distance))+' m'):'';
    const autoStatus=auto?(auto.blocked?'导览遇到阻挡':auto.completed?(auto.progress===1?'全路网导览完成':'可达路网导览完成'):auto.paused?'自动导览暂停':'自动导览 · '+(this.storyCamera?'故事视角':'追尾'))+' · 道路 '+auto.roadsCovered+'/'+auto.plan.roadTotals.length+' · '+Math.round(auto.progress*100)+'%':'';
    const status=this.messageTime>0?this.message:navStatus||autoStatus|| (this.view === 'overview' ? '完整校园 · 沙盘' :
      (this.gear === -1 ? 'R' : 'D') + ' · ' + Math.round(Math.abs(this.vehicle.speed) * 3.6) + ' km/h' +
      (Math.abs(this.vehicle.x-TEACH_CROSS_X)<520 && Math.abs(this.vehicle.z-TEACH_CROSS_Z)<135 && tourRoadDistance(this.vehicle.x,this.vehicle.z)<7 ? ' · '+crossRoadName(this.vehicle.x):''));
    if(this.status.textContent!==status)this.status.textContent=status;
  }

  private notify(message:string){this.message=message;this.messageTime=4;this.syncUI();}
  private showPoint(p:TourPoint,collect=false){
    this.activePoint=p;this.navigateButton.disabled=false;this.storyTitle.textContent=p.name;this.refreshDiscovery(p);
    this.storyText.textContent=guideText(p);
    this.chapterLabel.hidden=false;this.chapterLabel.textContent='校园故事 · '+({gate:'校门',architecture:'建筑',water:'水岸',sports:'运动',landmark:'地标',travel:'漫游'}[shotKind(p.id,p.name)]);
    if(collect&&!this.stamps.has(p.id)){
      this.stamps.add(p.id);try{saveStamps(localStorage,this.stamps);}catch{}
      this.storyText.textContent+=' · 新印章已收藏';
      this.refreshCollection();this.syncUI();
    }
  }
  private refreshCollection(){
    if(this.collection.hidden)return;
    this.collection.replaceChildren();
    const title=document.createElement('strong');title.textContent='校园印章册 · '+this.stamps.size+' / '+GUIDE_POINTS.length+' · 探索 '+this.discoveries.size+'/'+DISCOVERIES.length;
    this.collection.append(title);
    const list=document.createElement('div');list.className='campus-story-stamps';
    for(const p of GUIDE_POINTS){
      const stamp=document.createElement('span');
      const d=discoveryFor(p);stamp.textContent=(this.stamps.has(p.id)?'✓ ':'○ ')+p.name+(d&&this.discoveries.has(p.id)?' '+d.symbol:'');
      stamp.className=this.stamps.has(p.id)?'collected':'uncollected';list.append(stamp);
    }
    this.collection.append(list);
  }
  private refreshDiscovery(p:TourPoint){
    this.discoveryBox.replaceChildren();const d=discoveryFor(p);this.discoveryBox.hidden=!d;if(!d)return;
    const note=document.createElement('small');note.textContent=this.discoveries.has(p.id)?d.symbol+' 已获探索印章':'到达地标附近，展开模型并完成观察任务。';
    this.discoveryBox.append(note,this.button(d.title,()=>this.openDiscovery(p)));
  }
  private openDiscovery(p:TourPoint){
    const d=discoveryFor(p);if(!d)return;
    if(!canExplore(p,this.vehicle.x,this.vehicle.z)){this.notify('请先导航或驾驶到 '+p.name+' 附近');return;}
    const pos=exhibitPosition(p);
    if(!pos){this.notify('附近没有安全的展示空间，可先完成观察题');}
    else{
      this.exhibit.open(d.kind,pos);this.exhibitId=p.id;
      this.setView('overview');this.orbit.target.copy(pos).add(new THREE.Vector3(0,1.3,0));
      this.camera.position.copy(pos).add(new THREE.Vector3(10,10,13));this.orbit.update();
    }
    this.discoveryBox.replaceChildren();
    const q=document.createElement('p');q.textContent=d.question;
    this.discoveryBox.append(q);
    d.options.forEach((option,i)=>this.discoveryBox.append(this.button(option,()=>{
      if(!canExplore(p,this.vehicle.x,this.vehicle.z)){this.notify('请返回地标附近');return;}
      if(i!==d.answer){this.notify('再观察一下纸艺模型');return;}
      this.discoveries.add(p.id);this.stamps.add(p.id);
      try{saveDiscoveries(localStorage,this.discoveries);saveStamps(localStorage,this.stamps);}catch{}
      this.refreshDiscovery(p);this.refreshCollection();this.notify(d.symbol+' 探索印章已收藏');
    })));
    this.discoveryBox.append(this.button('收起展台',()=>{this.exhibit.hide();this.exhibitId=undefined;this.refreshDiscovery(p);}));
  }
  private navigate(){
    const target=this.activePoint;if(!target)return;
    if(!canJoinTour(this.vehicle.x,this.vehicle.z)){this.notify('请先自由驾驶回到道路上');return;}
    const plan=planLandmarkRoute(this.vehicle.x,this.vehicle.z,target.x,target.z);
    if(!plan){this.notify('该地标没有可达道路');return;}
    this.stopAuto();this.navigation=target;this.auto=new CampusAutoDriver(this.vehicle,plan);
    this.story.reset();this.storyCamera=true;this.gear=1;this.exhibit.hide();
    this.setView('drive');this.vehicle=this.previous=this.visual=this.auto.state;this.auto.paused=false;this.mapElapsed=1;
    if(this.auto.completed){this.showPoint(target,true);this.notify('已到达 '+target.name);}else this.follow(0,true);
    this.syncUI();
  }
  private applyConditions(){
    const c=this.conditions,p=campusLight(c,this.storyCamera);
    this.scene.background=new THREE.Color(p.background);
    this.hemisphere.color.setHex(p.sky);this.hemisphere.groundColor.setHex(p.ground);this.hemisphere.intensity=p.fill;
    this.sun.color.setHex(p.sun);this.sun.intensity=p.key;this.fill.intensity=c.time==='night'?.18:.42;
    this.sun.position.set(c.time==='dawn'?450:-450,c.time==='night'?310:c.time==='dawn'||c.time==='dusk'?180:600,c.time==='dawn'?-340:340);
    this.style.setSeason(c.season);this.style.setPageTint(p.pageTint);this.atmosphere.setConditions(c);
    this.conditionLabel.textContent=campusConditionLabel(c);this.conditionLabel.className='campus-condition-label';
    this.panel.dataset.weather=c.weather;this.panel.dataset.season=c.season;this.panel.dataset.time=c.time;
    this.applyFog();
  }
  private applyFog(){
    const p=campusLight(this.conditions,this.storyCamera);
    this.scene.fog=this.view==='drive'?new THREE.Fog(p.fogColor,p.near,p.far):null;
  }
  private applyPhotoLight(){
    this.sun.color.setHex([0xffdfb8,0xd8eaff,0xffb779][this.lightPreset]!);
    this.sun.intensity=[1.85,1.55,2.15][this.lightPreset]!;
    this.sun.position.set(...([-450,600,340] as const));
    if(this.lightPreset===2)this.sun.position.set(-480,180,220);
    if(this.lightPreset===1)this.sun.position.set(400,300,-350);
  }
  private enterPhoto(){
    if(this.photoMode)return;this.photoPrevious=this.view;this.photoLens=this.lensEnabled;
    const target=this.view==='drive'?new THREE.Vector3(this.visual.x,1.5,this.visual.z):this.orbit.target.clone();
    const position=this.camera.position.clone();
    this.setView('overview');this.orbit.target.copy(target);this.camera.position.copy(position);
    if(this.photoPrevious==='drive'&&this.camera.position.distanceTo(target)<22)this.camera.position.copy(target).add(new THREE.Vector3(18,15,18));
    this.orbit.update();this.photoMode=true;this.marker.visible=false;
    this.panel.classList.add('campus-photo-mode');this.photoTools.hidden=false;
    const range=this.photoTools.querySelector('input');if(range)range.value=String(this.camera.fov);
    const lighting=[...this.photoTools.querySelectorAll('button')].find(b=>b.textContent?.startsWith('光照：'));if(lighting)lighting.textContent='光照：暖昼';
  }
  private leavePhoto(){
    if(!this.photoMode)return;this.photoMode=false;this.lensEnabled=this.photoLens;this.lightPreset=0;this.applyConditions();
    this.panel.classList.remove('campus-photo-mode');this.photoTools.hidden=true;this.setView(this.photoPrevious);
  }
  private toggleAuto(){
    if(this.auto&&!this.auto.completed&&!this.auto.blocked){this.stopAuto();return;}
    // A newly started full tour always begins at the authored northeast gate.
    // Pausing/resuming and point-to-point navigation keep their current pose.
    this.vehicle=this.previous=this.visual=this.spawn();
    this.navigation=undefined;this.auto=new CampusAutoDriver(this.vehicle);
    this.story.reset();this.storyCamera=true;this.gear=1;
    this.setView('drive');this.vehicle=this.previous=this.visual=this.auto.state;
    this.auto.paused=false;this.follow(0,true);this.syncUI();
  }
  private stopAuto(){
    if(!this.auto)return;
    this.vehicle=this.previous=this.visual={...this.auto.state};
    this.auto=undefined;this.navigation=undefined;this.story.reset();this.storyCamera=false;this.accumulator=0;
    if(this.view==='drive')this.setDriveCamera();
    this.gear=1;this.mapElapsed=1;this.syncUI();
  }
  private toggleAutoPause(){
    if(!this.auto||this.auto.completed||this.auto.blocked)return;
    const paused=!this.auto.paused;
    if(!paused&&this.view==='overview')this.setView('drive');
    this.auto.paused=paused;
    this.vehicle=this.previous=this.visual={...this.auto.state,speed:0};
    this.accumulator=0;this.mapElapsed=1;this.syncUI();
  }
  private toggleStoryCamera(){
    if(this.view!=='drive')return;
    this.storyCamera=!this.storyCamera;this.setDriveCamera();this.syncUI();
  }
  private setDriveCamera(){
    this.camera.fov=this.storyCamera?42:62;this.camera.updateProjectionMatrix();
    this.applyFog();
  }
  private savePostcard(){
    try{
      const image=document.createElement('canvas');image.width=1200;image.height=850;
      const ctx=image.getContext('2d');if(!ctx)throw Error('canvas unavailable');
      ctx.fillStyle='#f1e7d3';ctx.fillRect(0,0,1200,850);
      const width=1120,height=685,ratio=Math.min(width/this.canvas.width,height/this.canvas.height);
      const w=this.canvas.width*ratio,h=this.canvas.height*ratio;
      ctx.fillStyle='#d8c8ae';ctx.fillRect(40,35,width,height);
      ctx.drawImage(this.canvas,40+(width-w)/2,35+(height-h)/2,w,h);
      const stamp=this.activePoint&&discoveryFor(this.activePoint);if(stamp){ctx.fillStyle='#b98443';ctx.fillRect(1010,55,130,62);ctx.fillStyle='#f1e7d3';ctx.font='bold 32px sans-serif';ctx.textAlign='center';ctx.fillText(stamp.symbol,1075,96);ctx.textAlign='left';}
      ctx.strokeStyle='#b8a68a';ctx.lineWidth=3;ctx.strokeRect(40,35,width,height);
      ctx.fillStyle='#4e6758';ctx.font='bold 30px sans-serif';ctx.fillText('珠海校区 · 纸艺校园明信片',44,771);
      ctx.font='22px sans-serif';ctx.fillText(this.activePoint?.name??'校园漫游',44,808);
      ctx.textAlign='right';ctx.fillText('PAPER RACER / '+this.stamps.size+' 枚印章',1156,808);
      const a=document.createElement('a');a.download='paper-campus-postcard.png';a.href=image.toDataURL('image/png');a.click();
      this.notify('明信片已生成');
    }catch{this.notify('当前浏览器无法导出明信片');}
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
    this.introTime=0;this.orbit.enabled=false;this.style.replay();this.applyIntro();
  }
  private applyIntro(){
    const pose=introPose(this.introTime??0,this.camera.aspect,this.camera.fov);
    this.orbit.target.copy(pose.target);this.camera.position.copy(pose.position);this.camera.lookAt(pose.target);
    this.orbit.maxDistance=Math.max(12000,overviewDistance(this.camera.aspect,this.camera.fov)*2);
  }
  private focusLandmark(l: TourPoint) {
    this.exhibit.hide();this.exhibitId=undefined;
    this.setView('overview');
    this.landmarkSelect.value = l.id;
    this.showPoint(l);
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
    this.style.setOverview(view==='overview');
    if(this.style.local)this.life.invalidate();
    if(view==='drive'&&this.style.local&&!this.auto)this.storyCamera=true;
    if(view==='drive'){this.exhibit.hide();this.exhibitId=undefined;}
    if(view==='overview'&&this.auto&&!this.auto.completed)this.auto.paused=true;
    if(view==='overview')this.story.update(0,this.visual.x,this.visual.z,false);
    this.introTime=null;
    this.style.finish();
    this.applyFog();
    this.clearInput();
    this.vehicle = { ...this.vehicle, speed: 0, lateralSpeed: 0, steering: 0, yawRate: 0 };
    this.previous=this.visual=this.vehicle;
    this.accumulator = 0;
    this.orbit.enabled = view === 'overview';
    if(view==='overview'){this.camera.fov=35;this.camera.updateProjectionMatrix();}else this.setDriveCamera();
    if (view === 'overview') this.fitOverview();
    else this.follow(0, true);
    this.marker.visible = view === 'overview';
    this.mapElapsed=1;this.updateCar();this.syncUI();
  }
  private toggleDirection() { this.gear = selectDirection(this.gear, this.vehicle.speed, true); this.syncUI(); }
  private reset() {
    this.stopAuto();this.story.reset();
    this.vehicle = this.spawn(); this.previous=this.visual=this.vehicle; this.gear = 1; this.accumulator = 0; this.clearInput();
    this.updateCar();this.mapElapsed=1;
    if (this.view === 'drive') this.follow(0, true);
  }

  update(dt: number) {
    if (this.keyboard.consumePressed('Escape')) { if(this.photoMode)this.leavePhoto();else this.onExit(); return; }
    if(this.photoMode){this.keyboard.clearPressed();this.ambience.setActive(!document.hidden);if(!document.hidden)this.orbit.update();return;}
    if (this.keyboard.consumePressed('c')) this.switchView();
    if (this.keyboard.consumePressed('t')) this.reset();
    if (this.keyboard.consumePressed('p')) this.toggleAutoPause();
    if (this.keyboard.consumePressed('v')) this.toggleStoryCamera();
    if (this.view === 'drive' && this.keyboard.consumePressed('r')) {this.stopAuto();this.toggleDirection();}
    this.keyboard.clearPressed();
    this.ambience.setActive(!document.hidden);
    if (document.hidden) { this.accumulator = 0; this.previous=this.visual=this.vehicle;return; }
    this.atmosphereDt=Math.min(dt,.1);
    if(this.adaptive&&this.view==='drive'&&!this.auto?.paused&&this.governor.sample(dt)){this.detailQuality=this.governor.quality;this.style.setQuality(this.detailQuality);this.life.invalidate();this.syncUI();}
    this.life.advance(Math.min(dt,.1));this.exhibit.update(Math.min(dt,.1));this.ambience.setZone(this.visual.x,this.visual.z);
    if(this.messageTime>0){this.messageTime=Math.max(0,this.messageTime-dt);if(!this.messageTime)this.syncUI();}
    if (this.view === 'overview') {
      if(this.introTime!==null){
        this.introTime=Math.min(INTRO_DURATION,this.introTime+Math.min(dt,.1));
        this.style.introUpdate(Math.min(dt,.1));this.applyIntro();
        if(this.introTime>=INTRO_DURATION){this.introTime=null;this.style.finish();this.orbit.enabled=true;this.orbit.update();}
      }else this.orbit.update();
      return;
    }
    const elapsed=Math.min(dt,.1);
    if(this.auto&&(this.keyboard.drivingActive||this.held.size))this.stopAuto();
    if(this.auto){this.updateAuto(elapsed);return;}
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
    this.updateStory(elapsed,false);
  }

  private updateAuto(dt:number){
    const auto=this.auto!;
    const wasComplete=auto.completed;
    const rate=auto.paused||auto.completed||auto.blocked?1:auto.rate;
    this.accumulator=Math.min(this.accumulator+dt*rate,FIXED*36);
    let guard=0;
    while(this.accumulator>=FIXED&&guard++<36){
      this.previous=this.vehicle;this.vehicle=auto.tick(FIXED);this.accumulator-=FIXED;
    }
    this.visual=interpolateTour(this.previous,this.vehicle,this.accumulator/FIXED);
    this.updateCar(dt*rate);this.follow(dt);this.updateStory(dt,true);
    if(this.navigation&&auto.completed&&!wasComplete){this.showPoint(this.navigation,true);this.notify('已到达 '+this.navigation.name);}
    this.uiElapsed+=dt;this.mapElapsed+=dt;
    if(this.uiElapsed>=.1){this.uiElapsed=0;this.syncUI();}
  }
  private updateStory(dt:number,automatic:boolean){
    const v=this.visual;
    const elapsed=this.auto?.paused?0:dt;
    this.style.update(v.x,v.z,v.yaw,v.speed,elapsed);
    const chapter=this.story.update(this.style.local?elapsed:dt,v.x,v.z,true,this.style.local?(x,z)=>this.style.isRevealed(x,z):undefined);
    if(chapter&&(!this.navigation||!this.auto?.completed))this.showPoint(chapter.point,true);
    // Actual nearby locations are also collectible in free driving.
    if(!automatic){
      const p=GUIDE_POINTS.find(p=>!this.stamps.has(p.id)&&Math.hypot(v.x-p.x,v.z-p.z)<32);
      if(p)this.showPoint(p,true);
    }
  }

  private updateCar(dt=0) {
    const v=this.visual;
    const y=campusGroundHeight(v.x,v.z);
    this.car.root.position.set(v.x,y+.03,v.z);
    this.car.root.rotation.set(campusPitch(v.x,v.z,v.yaw),v.yaw,0,'YXZ');
    for(const wheel of this.car.wheels)wheel.rotation.x+=v.speed*dt/.34;
    for(const wheel of this.car.frontWheels)wheel.rotation.y=-v.steering*.35;
    this.marker.position.set(v.x,y+.12,v.z);
    this.carShadow.position.set(v.x,y+.023,v.z);
    this.carShadow.rotation.set(-Math.PI/2,0,v.yaw);
  }
  private follow(dt: number, snap = false) {
    const v=this.visual,s=Math.sin(v.yaw),c=Math.cos(v.yaw);
    if(this.storyCamera&&this.director&&!this.reducedMotion){
      const chapter=this.auto?chapterForPose(v.x,v.z):undefined;
      const pose=directorPose(v,this.camera.aspect,chapter);
      this.desiredLook.copy(pose.target);this.desiredCamera.copy(pose.position);
      this.focusPoint.lerp(pose.focus,snap?1:1-Math.exp(-4*dt));
      this.panel.dataset.shot=chapter?shotKind(chapter.point.id,chapter.point.name):'travel';
    }else if(this.storyCamera){
      // Fixed world azimuth; height equals horizontal offset for a 45° look.
      const zoom=Math.max(1,1/Math.max(.55,this.camera.aspect));
      const offset=52*zoom,height=Math.SQRT2*offset;
      this.desiredLook.set(v.x,1.5,v.z);
      this.desiredCamera.set(v.x+offset,1.5+height,v.z+offset);this.focusPoint.copy(this.desiredLook);this.panel.dataset.shot='travel';
    }else{
      this.desiredCamera.set(v.x+s*7.6,3.1,v.z+c*7.6);
      this.desiredLook.set(v.x-s*6,1.3,v.z-c*6);this.focusPoint.copy(this.desiredLook);this.panel.dataset.shot='chase';
    }
    const y=campusGroundHeight(v.x,v.z);
    this.desiredCamera.y+=y;this.desiredLook.y+=y;this.focusPoint.y+=this.storyCamera&&this.director&&!this.reducedMotion?0:y;
    // A small leftward look on the westbound crest, not a camera teleport.
    if(this.storyCamera&&this.auto&&s>.55&&avenueRise(v.x,v.z)>.3){
      const weight=Math.min(.22,avenueRise(v.x,v.z)*.065);
      this.desiredLook.lerp(new THREE.Vector3(MAIN_LAKE.x,MAIN_LAKE_WATER_Y,MAIN_LAKE.z),weight);
      this.focusPoint.copy(this.desiredLook);
    }
    const alpha=snap?1:1-Math.exp(-(this.storyCamera?4:10)*dt);
    this.camera.position.lerp(this.desiredCamera,alpha);
    this.look.lerp(this.desiredLook,snap?1:1-Math.exp(-(this.storyCamera?4:12)*dt));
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
    ctx.clearRect(0,0,w,h); ctx.fillStyle = 'rgba(232,230,213,.34)'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle='rgba(91,164,183,.48)'; ctx.fillRect(x(SHORE_X),z(b.minZ),x(b.maxX)-x(SHORE_X),z(b.maxZ)-z(b.minZ));
    for(const p of [...HILLS,...LAKES]){
      ctx.fillStyle=p.height?'#86a36f':'#78b4c5';ctx.beginPath();
      if(p.outline){p.outline.forEach(([a,c],i)=>i?ctx.lineTo(x(a),z(c)):ctx.moveTo(x(a),z(c)));ctx.closePath();}
      else ctx.ellipse(x(p.x),z(p.z),p.rx*s,p.rz*s,0,0,Math.PI*2);ctx.fill();
    }
    for(const p of [...OPEN_SPACES,BASKETBALL_TERRACE]){
      ctx.fillStyle=p.height?'#a4a386':'#90ad70';ctx.beginPath();
      p.outline!.forEach(([a,c],i)=>i?ctx.lineTo(x(a),z(c)):ctx.moveTo(x(a),z(c)));ctx.closePath();ctx.fill();
    }
    ctx.fillStyle='#b65543';
    for(const p of CAMPUS_BLOCKS){
      ctx.save();ctx.fillStyle=p.kind==='sports'||p.kind==='court'||p.kind==='tennis'||p.kind==='football'?'#5e8a76':p.kind==='pool'?'#78b4c5':p.kind==='music'?'#f0ece2':'#b65543';ctx.translate(x(p.x),z(p.z));ctx.rotate(-p.yaw);
      if(p.kind==='haiqin'&&p.id.endsWith('-6')){
        ctx.beginPath();for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4,xx=Math.cos(a)*p.width*s*.27,zz=Math.sin(a)*p.depth*s*.48;i?ctx.lineTo(xx,zz):ctx.moveTo(xx,zz);}ctx.closePath();ctx.fill();
        for(const side of [-1,1])ctx.fillRect((side*.37-.115)*p.width*s,-p.depth*s*.41,p.width*s*.23,p.depth*s*.82);
      }else if(p.kind==='tianqin'){
        ctx.fillRect(-p.width*s*.115,-p.depth*s*.125,p.width*s*.23,p.depth*s*.25);
        for(let i=0;i<3;i++){ctx.save();ctx.rotate(-i*Math.PI*2/3);ctx.fillRect(-p.width*s*.10,-p.depth*s*.44,p.width*s*.20,p.depth*s*.39);ctx.restore();}
      }else if(p.kind==='sports'){
        ctx.fillRect(-p.width*s/2,-p.depth*s/2,p.width*s,p.depth*s);ctx.strokeStyle='#aa674a';ctx.lineWidth=2.5;ctx.beginPath();ctx.ellipse(0,0,p.width*s*.40,p.depth*s*.42,0,0,Math.PI*2);ctx.stroke();
      }else if(p.kind==='rong-plaza'){
        for(let i=0;i<3;i++){ctx.fillStyle=i%2?'#e5d8b9':'#c2ac89';ctx.beginPath();ctx.arc(0,0,p.width*s*(.49-i*.13),0,Math.PI*2);ctx.fill();}
      }else if(p.kind==='music'){ctx.beginPath();ctx.ellipse(0,0,p.width*s/2,p.depth*s/2,0,0,Math.PI*2);ctx.fill();}
      else ctx.fillRect(-p.width*s/2,-p.depth*s/2,p.width*s,p.depth*s);
      ctx.restore();
    }
    ctx.strokeStyle = '#424c46'; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const road of TOUR_ROADS) {
      ctx.beginPath();
      road.forEach(([a, c], i) => i ? ctx.lineTo(x(a), z(c)) : ctx.moveTo(x(a), z(c)));
      ctx.stroke();
    }
    ctx.strokeStyle='#ad916b';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x(LAKE_BRIDGE.westX),z(LAKE_BRIDGE.z));ctx.lineTo(x(LAKE_BRIDGE.eastX),z(LAKE_BRIDGE.z));ctx.stroke();
    ctx.fillStyle='#b05a43';for(const p of DRAGON_BOATS){ctx.save();ctx.translate(x(p.x),z(p.z));ctx.rotate(-p.yaw);ctx.fillRect(-3,-.9,6,1.8);ctx.restore();}
    ctx.fillStyle='#63865a';
    for(const t of HANLIN_TREES){ctx.beginPath();ctx.arc(x(t.x),z(t.z),1,0,Math.PI*2);ctx.fill();}
    ctx.fillStyle='#78955e';ctx.beginPath();ctx.arc(x(ROUNDABOUT.x),z(ROUNDABOUT.z),Math.max(1.5,ROUNDABOUT.island*s),0,Math.PI*2);ctx.fill();
    ctx.fillStyle = '#496c66';
    for (const l of LANDMARKS) {
      ctx.beginPath(); ctx.arc(x(l.x),z(l.z),4,0,Math.PI*2); ctx.fill();
    }
    ctx.font='bold 16px sans-serif';ctx.textAlign='center';ctx.textBaseline='bottom';ctx.strokeStyle='#f7f0df';ctx.lineWidth=3;ctx.fillStyle='#465448';
    for(const label of TOUR_ROAD_LABELS){ctx.strokeText(label.name,x(label.x),z(label.z)-3);ctx.fillText(label.name,x(label.x),z(label.z)-3);}
    this.drawMap();
  }
  private drawMap(){
    const ctx=this.map.getContext('2d');if(!ctx)return;
    const b=TOUR_BOUNDS,w=this.map.width,h=this.map.height,s=Math.min((w-12)/b.width,(h-12)/b.depth);
    ctx.clearRect(0,0,w,h);ctx.globalAlpha=.65;ctx.drawImage(this.mapBase,0,0);ctx.globalAlpha=1;
    if(this.navigation&&this.auto){
      ctx.strokeStyle='#278b92';ctx.lineWidth=5;ctx.lineCap='round';ctx.beginPath();
      for(const l of this.auto.plan.legs){ctx.moveTo(w/2+(l.a[0]-b.x)*s,h/2+(l.a[1]-b.z)*s);ctx.lineTo(w/2+(l.b[0]-b.x)*s,h/2+(l.b[1]-b.z)*s);}ctx.stroke();
    }
    if(this.auto&&!this.navigation){
      ctx.strokeStyle='#b98443';ctx.lineWidth=4.5;ctx.lineCap='round';ctx.beginPath();
      for(const id of this.auto.covered){const e=AUTO_GRAPH.edges[id]!,a=AUTO_GRAPH.nodes[e.a]!,c=AUTO_GRAPH.nodes[e.b]!;
        ctx.moveTo(w/2+(a[0]-b.x)*s,h/2+(a[1]-b.z)*s);ctx.lineTo(w/2+(c[0]-b.x)*s,h/2+(c[1]-b.z)*s);}
      ctx.stroke();
    }
    const px=Math.max(19,Math.min(w-19,w/2+(this.visual.x-b.x)*s)),pz=Math.max(19,Math.min(h-19,h/2+(this.visual.z-b.z)*s));
    ctx.save();ctx.translate(px,pz);
    ctx.fillStyle='rgba(255,250,233,.92)';ctx.strokeStyle='#49372e';ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(0,0,16,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.rotate(-this.visual.yaw);ctx.fillStyle='#be293d';ctx.strokeStyle='#fff7e6';ctx.lineWidth=2.2;ctx.lineJoin='round';
    ctx.beginPath();ctx.moveTo(0,-13);ctx.lineTo(9,10);ctx.lineTo(0,5);ctx.lineTo(-9,10);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
  }

  render(renderer: THREE.WebGLRenderer) {
    const diagnostics=this.styleDiagnostics||this.performanceDiagnostics,start=diagnostics?performance.now():0;
    const aspect = Math.max(0.1, this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight));
    if (Math.abs(aspect - this.aspect) > 0.001) {
      this.aspect = aspect;
      this.camera.aspect = aspect; this.camera.updateProjectionMatrix();
      if (this.view === 'overview'&&!this.photoMode) {if(this.introTime!==null)this.applyIntro();else if(!this.exhibitId)this.fitOverview();}
    }
    if(this.mapElapsed>=.067){this.mapElapsed=0;this.drawMap();}
    this.style.render(this.camera.position,this.camera);
    this.atmosphere.update(this.car,this.view==='drive'&&!this.photoMode&&!this.auto?.paused&&!document.hidden?this.atmosphereDt:0,this.view==='drive'&&!this.photoMode,(x,z)=>this.style.isRevealed(x,z));
    this.atmosphereDt=0;
    if(diagnostics&&this.style.inspect)this.panel.dataset.storybookState=JSON.stringify(this.style.inspect());
    this.life.renderNear(this.camera.position,this.view==='drive',this.style.local?(x,z)=>this.style.isRevealed(x,z):undefined,this.detailQuality);
    const preset=CAMPUS_DETAIL[this.detailQuality],useLens=this.lensEnabled&&preset.lensSize>0&&this.introTime===null&&(this.view==='overview'||this.storyCamera);
    const oldReset=renderer.info.autoReset;
    if(diagnostics){renderer.info.autoReset=false;renderer.info.reset();}
    try{
      if(useLens)this.lens.render(renderer,this.scene,this.camera,this.view==='overview'?this.orbit.target:this.focusPoint,preset.lensSize,this.view==='drive'?.72:1);
      else renderer.render(this.scene,this.camera);
      if(diagnostics){renderer.getDrawingBufferSize(this.renderStats);this.panel.dataset.performance=JSON.stringify({frame:++this.frameSerial,quality:this.detailQuality,lens:useLens,view:this.view,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,ms:performance.now()-start,width:this.renderStats.x,height:this.renderStats.y});}
    }finally{if(diagnostics)renderer.info.autoReset=oldReset;}
    if(this.photoPending){this.photoPending=false;this.savePostcard();}
  }

  dispose() {
    this.clearInput();
    this.orbit.dispose();
    window.removeEventListener('blur', this.clearInput);
    document.removeEventListener('visibilitychange', this.clearInput);
    this.panel.remove();
    this.lens.dispose();this.ambience.dispose();this.exhibit.dispose();
    disposeScene(this.scene);
  }
}
