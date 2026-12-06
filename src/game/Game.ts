import {conditionsFromUrl,writeCampusConditions,loadCampusConditions,saveCampusConditions,DEFAULT_CAMPUS_CONDITIONS,type CampusConditions} from '../world/campus/CampusConditions';
import * as THREE from 'three';
import { KeyboardSource } from '../input/KeyboardSource';
import { TouchSource } from '../input/TouchSource';
import { HandSource } from '../input/HandSource';
import { getTrackDef, resolveRaceTrack, RACE_TRACKS, TUTORIAL_TRACK, type TrackDef } from '../world/TrackData';
import { buildTrack, createGround, createTrackMeshes, trackSurface, recoveryProjection, type BuiltTrack } from '../world/TrackBuilder';
import { createScenery } from '../world/Scenery';
import { mainRoadSupport, wheelSupportLift } from '../world/RoadSupport';
import { chooseRecovery } from './VehicleRecovery';
import { ShortcutCourse } from '../world/ShortcutCourse';
import { paperDamage } from '../vehicle/PaperDamage';
import { FoldTrack } from '../world/FoldTrack';
import { PaperInteractions } from '../world/PaperInteractions';
import { inFoldZone } from '../world/TrackData';
import { createBiomeGround, updateBiomeScenery } from '../world/BiomeScenery';
import { PaperLighting } from '../world/PaperLighting';
import { PaperSky, skyPreset } from '../world/Sky';
import { ContactShadow } from '../world/ContactShadow';
import { disposeScene } from '../world/disposeScene';
import { createRaceEnvironment, type RaceEnvironment } from '../world/RaceEnvironment';
import { createTutorialProps } from '../world/TutorialProps';
import { generateObstacles, OBSTACLE_COLORS, ObstacleField, type ObstacleImpact } from '../world/Obstacles';
import { Confetti } from '../world/Confetti';
import { PaperMotion, speedFeedback, shakeStrength } from '../world/PaperMotion';
import { SpeedLines } from '../ui/SpeedLines';
import { CAMPUS_TRACK_ID } from '../world/CampusRoutes';
import { TUTORIAL_STATIONS } from '../world/TutorialData';
import { getCar, type CarSpec } from '../vehicle/carData';
import {
  createVehicleState,
  MAX_GEAR, REVERSE_GEAR, DIRECTION_SHIFT_SPEED, automaticGear, selectDirection, driftAngle,
  stepVehicle,
  type ControlState,
  type VehicleState,
} from '../vehicle/Vehicle';
import { carFootprint, createCarModel, type CarModel } from '../vehicle/CarModel';
import { stepVertical, type VerticalState } from '../vehicle/VerticalMotion';
import { roadPose } from '../vehicle/VehiclePose';
import { createCockpit } from '../vehicle/Cockpit';
import { RaceSession, formatTime, VEHICLE_RESET_PENALTY } from './RaceSession';
import { collideWithRival, createRivals, racePosition, stepRivals, type Rival } from './Rivals';
import { TutorialDirector, type TutorialTelemetry } from './TutorialDirector';
import { GUEST_NAME, SettingsStore, TIMES_OF_DAY, WEATHER_TYPES, type Account, type InputMode, type TimeOfDay, type Weather } from './Settings';
import { parseSeed } from './seed';
import { Screens } from '../ui/screens';
import { MiniMap } from '../ui/MiniMap';
import { CampusTour } from './CampusTour';
import { parseCampusStyle,loadCampusStyle,saveCampusStyle,type CampusStyleId } from '../world/campus/styles/CampusStyle';

const FIXED_DT = 1 / 120;
const MAX_FRAME_DT = 0.1;
const COUNTDOWN_SECONDS = 3;
const GO_DISPLAY_MS = 700;
const ZERO_INPUT: ControlState = { steer: 0, throttle: 0, brake: 0, handbrake: false };

type GameState =
  | 'login'
  | 'prompt'
  | 'garage'
  | 'track-select'
  | 'countdown'
  | 'racing'
  | 'paused'
  | 'results'
  | 'tutorial'
  | 'tutorial-done'
  | 'campus-tour';

type CameraMode = 'third' | 'first';

export class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1200);
  private readonly cockpit = createCockpit();
  private readonly lighting = new PaperLighting(this.scene);
  private readonly sky = new PaperSky(this.scene);
  private readonly keyboard = new KeyboardSource();
  private readonly touch: TouchSource;
  private readonly hand: HandSource;
  private readonly settings = new SettingsStore();
  private readonly screens: Screens;
  private campusTour?: CampusTour;
  private readonly minimap: MiniMap;
  private readonly minimapRivals: HTMLElement;
  private readonly canvas: HTMLCanvasElement;

  private readonly hud: HTMLElement;
  private readonly overlay: HTMLElement;
  private readonly speedElement: HTMLElement;
  private readonly lapElement: HTMLElement;
  private readonly positionElement: HTMLElement;
  private readonly positionStat: HTMLElement;
  private readonly timeElement: HTMLElement;
  private readonly bestLapElement: HTMLElement;
  private readonly lapStat: HTMLElement;
  private readonly bestStat: HTMLElement;
  private readonly timeLabel: HTMLElement;
  private readonly sceneLabel: HTMLElement;
  private readonly viewLabel: HTMLElement;
  private readonly tutorialHud: HTMLElement;
  private readonly tutorialStepElement: HTMLElement;
  private readonly tutorialMessageElement: HTMLElement;
  private readonly tutorialProgressBar: HTMLElement;
  private readonly throttleBar: HTMLElement;
  private readonly brakeBar: HTMLElement;
  private readonly countdownElement: HTMLElement;
  private readonly debugElement: HTMLElement;
  private readonly tutorialDebugElement: HTMLElement;
  private readonly wheelWidget: HTMLElement;
  private readonly wheelVisual: HTMLElement;
  private readonly inputStatus: HTMLElement;
  private readonly handPointsElement: HTMLElement;
  private readonly helpElement: HTMLElement;
  private readonly lightsButton: HTMLButtonElement;
  private readonly gearControls: HTMLElement;
  private readonly gearDisplay: HTMLElement;
  private readonly directionButton: HTMLButtonElement;
  private readonly driftIndicator: HTMLElement;
  private readonly driftAngleElement: HTMLElement;
  private readonly driftMeter: HTMLElement;
  private readonly driveProgress: HTMLElement;
  private readonly driveProgressLabel: HTMLElement;
  private readonly mapLegend: HTMLElement;
  private readonly lapLabel: HTMLElement;
  private readonly bestLabel: HTMLElement;
  private directionMessageUntil = 0;
  private readonly gestureHud: HTMLElement;
  private readonly gestureStatus: HTMLElement;
  private readonly gestureInstructions: HTMLElement;
  private readonly gestureDetails: HTMLElement;
  private readonly gestureSteer: HTMLElement;
  private readonly gestureToggle: HTMLButtonElement;
  private readonly calibrateButton: HTMLButtonElement;
  private lostPauseShown = false;

  private state: GameState = 'login';
  private account: Account | null = null;
  private settingsReturn: GameState | null = null;
  private pausedFrom: 'racing' | 'countdown' | 'tutorial' | null = null;
  private settingsOpen = false;

  private world?: THREE.Group;
  private scenery?: THREE.Group;
  private track?: BuiltTrack;
  private trackDef?: TrackDef;
  private car?: CarModel;
  private spec: CarSpec = getCar('paper-dart');
  private vehicle: VehicleState = createVehicleState();
  private vertical: VerticalState = { y: 0, speed: 0, grounded: true };
  private race?: RaceSession;
  private tutorial?: TutorialDirector;
  private lastTrackIndex = 0;
  private seed = 0;
  private obstacleField?: ObstacleField;
  private folds?: FoldTrack;
  private shortcuts?: ShortcutCourse;
  private paperInteractions?: PaperInteractions;
  private rivals: Rival[] = [];
  private contactShadows: { car: CarModel; shadow: ContactShadow }[] = [];
  private confetti?: Confetti;
  private motion?: PaperMotion;
  private campusGuide?: THREE.Mesh;
  private readonly speedLines = new SpeedLines();
  private reducedMotion = this.settings.reducedMotion();
  private speedEffect = 0;
  private previousSpeed = 0;
  private shakeAmount = 0;
  private shakePhase = 0;
  private environment?: RaceEnvironment;
  private gear = 1;
  private impactRoll = 0;
  private impactPitch = 0;
  private impactRollVelocity = 0;
  private impactPitchVelocity = 0;
  private rolloverTime = 0;
  private rolloverDirection = 1;
  private collisionCooldown = 0;
  private handlingPenalty = 0;
  private cameraShake = 0;

  private cameraMode: CameraMode = 'third';
  private cameraTarget: CameraMode = 'third';
  private cameraBlend = 1;
  private accumulator = 0;
  private lastFrame = 0;
  private lastInput: ControlState = { ...ZERO_INPUT };
  private elapsed = 0;
  private tutorialElapsed = 0;
  private lastAlongS = 0;
  private raceDistance = 0;
  private recoveryRaceDistance = 0;
  private resetNoticeUntil = 0;
  private recoveryGrace=0;
  private countdownLeft = 0;
  private goVisibleUntil = 0;
  private debugVisible = false;
  private tutorialDebugVisible = false;
  private fps = 60;

  private readonly wheelRadius = 0.34;
  private readonly targetCameraPosition = new THREE.Vector3();
  private readonly targetLookAt = new THREE.Vector3();
  private readonly smoothedLookAt = new THREE.Vector3();
  private readonly desiredCamera = new THREE.Vector3();
  private readonly desiredLookAt = new THREE.Vector3();
  private readonly scratchPosition = new THREE.Vector3();

  constructor() {
    document.documentElement.dataset.motion = this.reducedMotion ? 'reduced' : 'normal';
    this.canvas = requiredElement<HTMLCanvasElement>('#scene');
    this.hud = requiredElement('#hud');
    this.overlay = requiredElement('#overlay');
    this.speedElement = requiredElement('#speed');
    this.lapElement = requiredElement('#lap');
    this.positionElement = requiredElement('#race-position');
    this.positionStat = requiredElement('#position-stat');
    this.timeElement = requiredElement('#time');
    this.bestLapElement = requiredElement('#best-lap');
    this.lapStat = requiredElement('#lap-stat');
    this.bestStat = requiredElement('#best-stat');
    this.timeLabel = requiredElement('#time-label');
    this.sceneLabel = requiredElement('#scene-label');
    this.viewLabel = requiredElement('#view-label');
    this.tutorialHud = requiredElement('#tutorial-hud');
    this.tutorialStepElement = requiredElement('#tutorial-step');
    this.tutorialMessageElement = requiredElement('#tutorial-message');
    this.tutorialProgressBar = requiredElement('#tutorial-progress-bar');
    this.throttleBar = requiredElement('#throttle-bar');
    this.brakeBar = requiredElement('#brake-bar');
    this.countdownElement = requiredElement('#countdown');
    this.debugElement = requiredElement('#debug');
    this.tutorialDebugElement = requiredElement('#tutorial-debug');
    this.wheelWidget = requiredElement('#wheel-widget');
    this.wheelVisual = requiredElement('#wheel-visual');
    this.inputStatus = requiredElement('#input-status');
    this.handPointsElement = requiredElement('#hand-points');
    this.helpElement = requiredElement('#help');
    this.lightsButton = requiredElement<HTMLButtonElement>('#lights-button');
    this.gearControls = requiredElement('#gear-controls');
    this.gearDisplay = requiredElement('#gear-display');
    this.directionButton = requiredElement<HTMLButtonElement>('#direction-button');
    this.driftIndicator = requiredElement('#drift-indicator');
    this.driftAngleElement = requiredElement('#drift-angle');
    this.driftMeter = requiredElement('#drift-meter');
    this.driveProgress = requiredElement('#drive-progress');
    this.driveProgressLabel = requiredElement('#drive-progress-label');
    this.mapLegend = requiredElement('#map-legend');
    this.lapLabel = requiredElement('#lap-label');
    this.bestLabel = requiredElement('#best-label');
    this.gestureHud = requiredElement('#gesture-hud');
    this.gestureStatus = requiredElement('#gesture-status');
    this.gestureInstructions = requiredElement('#gesture-instructions');
    this.gestureDetails = requiredElement('#gesture-details');
    this.gestureSteer = requiredElement('#gesture-steer');
    this.gestureToggle = requiredElement<HTMLButtonElement>('#gesture-toggle');
    this.calibrateButton = requiredElement<HTMLButtonElement>('#calibrate-button');
    this.screens = new Screens(requiredElement('#screen-root'));
    this.minimap = new MiniMap(requiredElement<HTMLCanvasElement>('#minimap-canvas'));
    this.minimapRivals = requiredElement('#minimap-rivals');
    this.touch = new TouchSource(
      this.wheelWidget,
      requiredElement('#throttle-pedal'),
      requiredElement('#brake-pedal'),
      requiredElement('#drift-pedal'),
    );
    this.hand = new HandSource();

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene.background = new THREE.Color(0xf4efe4);
    this.scene.fog = new THREE.Fog(0xf4efe4, 150, 560);
    this.lighting.setQuality(this.renderer, this.settings.shadowQuality());
    this.camera.add(this.cockpit.root);
    this.scene.add(this.camera);

    window.addEventListener('resize', this.resize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    requiredElement('#view-button').addEventListener('click', () => this.toggleCamera());
    this.lightsButton.addEventListener('click', () => this.toggleHeadlights());
    this.directionButton.addEventListener('click', () => this.toggleDirection());
    requiredElement('#transmission-button').addEventListener('click', () => this.toggleTransmission());
    requiredElement('#gear-down').addEventListener('click', () => this.shiftGear(-1));
    requiredElement('#gear-up').addEventListener('click', () => this.shiftGear(1));
    requiredElement('#vehicle-reset-button').addEventListener('click', () => this.resetVehicle());
    requiredElement('#pause-button').addEventListener('click', () => {
      if (this.state === 'racing') this.pauseGame('racing');
    });
    requiredElement('#resume-button').addEventListener('click', () => this.resumeGame());
    requiredElement('#restart-button').addEventListener('click', () => this.restartCurrent());
    requiredElement('#overlay-track-button').addEventListener('click', () => this.showTrackSelect());
    requiredElement('#overlay-settings-button').addEventListener('click', () => this.openSettings());
    this.gestureToggle.addEventListener('click', () => {
      const mode: InputMode = this.effectiveInputMode() === 'hand' ? 'keyboard' : 'hand';
      this.mutateAccount({ inputMode: mode });
      this.keyboard.clearAll();
      this.touch.reset();
      this.lostPauseShown = false;
      if (mode === 'hand') void this.hand.enable();
      else this.hand.disable();
    });
    this.calibrateButton.addEventListener('click', () => {
      if (!this.hand.calibrate()) {
        this.gestureInstructions.textContent = this.hand.setupStage === 'travel'
          ? '请先向左右和上下充分移动双手，然后张开双手再点完成。'
          : '请将两只张开的手放入画面，右手留出右侧空间，保持中立。';
      } else this.gestureInstructions.textContent = '';
    });
    requiredElement('#recalibrate-button').addEventListener('click', () => {
      this.hand.resetCalibration();
      this.gestureInstructions.textContent = '';
    });
    const gestureOptions = this.hand.controller.options;
    for (const [selector, key] of [
      ['#gesture-sensitivity', 'sensitivity'], ['#gesture-deadzone', 'deadzone'],
      ['#gesture-loss', 'lossGraceMs'], ['#gesture-pause', 'bothLostMs'],
      ['#gesture-dwell', 'dwellMs'],
    ] as const) {
      const input = requiredElement<HTMLInputElement>(selector);
      input.addEventListener('input', () => {
        if (input.validity.valid && Number.isFinite(input.valueAsNumber)) gestureOptions[key] = input.valueAsNumber;
      });
    }

    this.resize();
    this.bootFromUrl();
  }

  start(): void {
    this.lastFrame = performance.now();
    requestAnimationFrame(this.frame);
  }

  dispose(): void {
    this.campusTour?.dispose();
    this.campusTour = undefined;
    this.keyboard.dispose();
    this.touch.dispose();
    this.hand.dispose();
    this.screens.hide();
    window.removeEventListener('resize', this.resize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.clearWorld();
    disposeScene(this.cockpit.root);
    this.lighting.dispose();
    this.sky.dispose();
    this.speedLines.dispose();
    this.renderer.dispose();
  }

  // ---------- boot & menus ----------

  private bootFromUrl(): void {
    const params = new URLSearchParams(location.search);
    const scene = params.get('scene');
    let account = this.settings.currentAccount() ?? this.settings.createGuest();
    this.account = account;

    if (scene === 'campus-tour') {
      this.startCampusTour(account, getCar(params.get('car') ?? account.carId),parseCampusStyle(params.get('style')),conditionsFromUrl(params));
      return;
    }
    if (scene === 'tutorial') {
      const step = clampNumber(Number(params.get('step') ?? '1'), 1, TUTORIAL_STATIONS.length);
      this.beginTutorial(account, getCar(params.get('car') ?? 'paper-dart'), step);
      return;
    }
    if (scene === 'race') {
      const weather = params.get('weather');
      const timeOfDay = params.get('time');
      if (WEATHER_TYPES.some((item) => item === weather)) account = { ...account, weather: weather as Weather };
      if (TIMES_OF_DAY.some((item) => item === timeOfDay)) account = { ...account, timeOfDay: timeOfDay as TimeOfDay };
      const def = getTrackDef(params.get('track') ?? 'paper-loop');
      this.startRace(account, getCar(params.get('car') ?? account.carId), def, parseSeed(params.get('seed')));
      return;
    }
    this.showLogin();
  }

  private showLogin(): void {
    this.state = 'login';
    this.account = null;
    this.pausedFrom = null;
    this.setHudVisible(false);
    this.overlay.hidden = true;
    this.settingsOpen = false;
    this.settingsReturn = null;
    this.keyboard.clearAll();
    this.screens.showLogin({
      accounts: this.settings.list(),
      draftMode: this.settings.draftInputMode(),
      onStart: (name, mode) => this.login(name, mode),
      onGuest: (mode) => {
        this.settings.setDraftInputMode(mode);
        this.account = this.settings.createGuest(mode);
        this.settings.setCurrent(null);
        this.afterLogin();
      },
      onDelete: (name) => {
        this.settings.remove(name);
        this.showLogin();
      },
      onSettings: () => this.openSettings(),
      onModeChange: (mode) => this.settings.setDraftInputMode(mode),
    });
  }

  private login(name: string, mode: InputMode): void {
    this.settings.setDraftInputMode(mode);
    const existing = this.settings.find(name);
    if (existing) {
      this.account = this.settings.update(name, { inputMode: mode }) ?? existing;
    } else {
      const created = this.settings.create(name, mode);
      if (!created.ok) return;
      this.account = created.account;
    }
    this.settings.setCurrent(this.account.name);
    this.afterLogin();
  }

  private afterLogin(): void {
    if (!this.account) return this.showLogin();
    if (!this.account.tutorialDone && !this.account.skipTutorialPrompt) this.showTutorialPrompt();
    else this.showGarage();
  }

  private showTutorialPrompt(): void {
    if (!this.account) return this.showLogin();
    this.state = 'prompt';
    this.setHudVisible(false);
    this.screens.showTutorialPrompt(this.account, {
      onTutorial: () => this.beginTutorial(this.account!, getCar(this.account!.carId), 1),
      onRace: () => this.showGarage(),
      onSkipChange: (skip) => this.mutateAccount({ skipTutorialPrompt: skip }),
    });
  }

  private showGarage(): void {
    if (!this.account) return this.showLogin();
    this.hand.disable();
    this.state = 'garage';
    this.setHudVisible(false);
    this.overlay.hidden = true;
    this.keyboard.clearAll();
    const account = this.account;
    this.screens.showGarage({
      account,
      progress: {
        bestLap: this.settings.bestLapAcross(account.name, RACE_TRACKS.map((track) => track.id)),
        racesCompleted: account.racesCompleted,
      },
      onConfirm: (carId) => {
        this.mutateAccount({ carId });
        this.showTrackSelect();
      },
      onBack: () => this.showLogin(),
      onSettings: () => this.openSettings(),
    });
  }

  private showTrackSelect(): void {
    if (!this.account) return this.showLogin();
    this.hand.disable();
    this.state = 'track-select';
    this.setHudVisible(false);
    this.overlay.hidden = true;
    this.settingsOpen = false;
    this.keyboard.clearAll();
    const account = this.account;
    const bestLaps: Record<string, number> = {};
    for (const track of RACE_TRACKS) bestLaps[track.id] = this.settings.readBestLap(account.name, track.id);
    this.screens.showTrackSelect({
      account,
      bestLaps,
      onTour: () => this.screens.showCampusStyle(loadCampusStyle(),loadCampusConditions(),(style,conditions)=>{const current=this.account??account;saveCampusStyle(style);saveCampusConditions(conditions);this.startCampusTour(current,getCar(current.carId),style,conditions);},()=>this.showTrackSelect()),
      onConditions: (weather, timeOfDay) => this.mutateAccount({ weather, timeOfDay }),
      onStart: (trackId, seedText) => {
        const current = this.account ?? account;
        const def = getTrackDef(trackId);
        if (def.kind === 'tutorial') this.beginTutorial(current, getCar(current.carId), 1);
        else this.startRace(current, getCar(current.carId), def, parseSeed(seedText));
      },
      onBack: () => this.showGarage(),
      onSettings: () => this.openSettings(),
    });
  }

  private openSettings(): void {
    if (!this.account) {
      this.account = this.settings.createGuest(this.settings.draftInputMode());
    }
    this.settingsReturn = this.state;
    this.settingsOpen = true;
    if (this.state === 'paused') this.overlay.hidden = true;
    this.screens.showSettings({
      account: this.account,
      shadowQuality: this.settings.shadowQuality(),
      reducedMotion: this.reducedMotion,
      onReducedMotion: (value) => { this.settings.setReducedMotion(value); this.reducedMotion = value; document.documentElement.dataset.motion=value?'reduced':'normal'; },
      onShadowQuality: (quality) => {
        this.settings.setShadowQuality(quality);
        this.lighting.setQuality(this.renderer, quality);
        this.environment?.setQuality(quality);
        this.motion?.setQuality(quality);
      },
      onInputMode: (mode) => {
        this.settings.setDraftInputMode(mode);
        this.mutateAccount({ inputMode: mode });
        if (mode === 'hand' && this.state === 'paused') void this.hand.enable();
        else if (mode !== 'hand') this.hand.disable();
      },
      onAutoThrottle: (enabled) => this.mutateAccount({ autoThrottle: enabled }),
      onManualTransmission: (enabled) => this.setTransmission(enabled),
      onResetCalibration: () => {
        this.hand.resetCalibration();
      },
      onClearData: () => {
        this.settings.clearAll();
        this.reducedMotion = this.settings.reducedMotion();
        document.documentElement.dataset.motion = this.reducedMotion?'reduced':'normal';
        this.lighting.setQuality(this.renderer, this.settings.shadowQuality());
        this.environment?.setQuality(this.settings.shadowQuality());
        this.settingsOpen = false;
        this.settingsReturn = null;
        this.account = null;
        this.screens.hide();
        this.showLogin();
      },
      onClose: () => this.closeSettings(),
    });
  }

  private closeSettings(): void {
    const target = this.settingsReturn;
    this.settingsOpen = false;
    this.settingsReturn = null;
    this.screens.hide();
    switch (target) {
      case 'garage':
        this.showGarage();
        break;
      case 'track-select':
        this.showTrackSelect();
        break;
      case 'paused':
        this.state = 'paused';
        this.overlay.hidden = false;
        break;
      default:
        this.showLogin();
        break;
    }
  }

  private mutateAccount(patch: Partial<Account>): void {
    if (!this.account) return;
    this.account = { ...this.account, ...patch };
    if (this.account.name !== GUEST_NAME) {
      this.account = this.settings.update(this.account.name, patch) ?? this.account;
    }
  }

  private startCampusTour(account: Account, spec: CarSpec, style:CampusStyleId='classic',conditions:CampusConditions=DEFAULT_CAMPUS_CONDITIONS): void {
    this.campusTour?.dispose();
    this.account = account;
    this.hand.disable();
    this.touch.reset();
    this.clearWorld();
    this.trackDef = undefined;
    this.state = 'campus-tour';
    this.settingsOpen = false;
    this.pausedFrom = null;
    this.screens.hide();
    this.setHudVisible(false);
    this.overlay.hidden = true;
    this.keyboard.clearAll();
    const url = new URL(location.href);
    for (const key of ['track', 'seed', 'step', 'weather', 'time','season']) url.searchParams.delete(key);
    url.searchParams.set('scene', 'campus-tour');
    writeCampusConditions(url.searchParams,conditions);
    if(style==='classic')url.searchParams.delete('style');else url.searchParams.set('style',style);
    url.searchParams.set('car', spec.id);
    history.replaceState(history.state, '', url);
    this.campusTour = new CampusTour(this.canvas, spec, this.keyboard, () => {
      this.campusTour?.dispose();
      this.campusTour = undefined;
      this.keyboard.clearAll();
      url.searchParams.delete('scene');
      url.searchParams.delete('car');
      url.searchParams.delete('style');
      for(const key of ['weather','time','season'])url.searchParams.delete(key);
      history.replaceState(history.state, '', url);
      this.showTrackSelect();
    }, this.reducedMotion, this.settings.shadowQuality(),style,conditions,changed=>{saveCampusConditions(changed);writeCampusConditions(url.searchParams,changed);history.replaceState(history.state,'',url);});
    this.keysClearAndResetClock();
  }

  // ---------- starting a run ----------

  private beginTutorial(account: Account, spec: CarSpec, step: number): void {
    this.account = account;
    this.lostPauseShown = false;
    const url = new URL(location.href);
    url.searchParams.set('scene', 'tutorial');
    url.searchParams.set('step', String(step));
    url.searchParams.delete('track');
    url.searchParams.delete('seed');
    url.searchParams.delete('weather');
    url.searchParams.delete('time');
    history.replaceState(history.state, '', url);
    this.hand.disable();
    if (account.inputMode === 'hand') void this.hand.enable();
    const station = TUTORIAL_STATIONS[clampNumber(step, 1, TUTORIAL_STATIONS.length) - 1]!;
    const startS = station.startS ?? Math.max(0, station.activateAt - 3);
    this.buildWorld(TUTORIAL_TRACK, spec, startS);
    this.race = undefined;
    this.tutorial = new TutorialDirector(this.telemetry(ZERO_INPUT), step);
    this.tutorial.onResult = (resultStation, result) => {
      if (result === 'passed') this.showBanner(`${resultStation.title} 完成`, 'success');
      else if (result === 'failed') this.showBanner(`${resultStation.title}：再试一次`, 'warning');
      else if (result === 'skipped') this.showBanner('本关已自动跳过', 'success');
    };
    this.tutorialElapsed = 0;
    this.accumulator = 0;
    this.state = 'tutorial';
    this.settingsOpen = false;
    this.screens.hide();
    this.overlay.hidden = true;
    this.setHudVisible(true);
    this.tutorialHud.hidden = false;
    this.lapStat.hidden = true;
    this.positionStat.hidden = true;
    this.bestStat.hidden = true;
    this.timeLabel.textContent = '总用时';
    this.keysClearAndResetClock();
    this.updateTutorialHud();
    this.updateHud();
  }

  private startRace(account: Account, spec: CarSpec, def: TrackDef, seed: number): void {
    def = resolveRaceTrack(def, seed);
    this.account = account;
    this.lostPauseShown = false;
    this.hand.disable();
    if (account.inputMode === 'hand') void this.hand.enable();
    this.seed = seed;
    const url = new URL(location.href);
    url.searchParams.set('scene', 'race');
    url.searchParams.set('track', def.id);
    url.searchParams.set('seed', String(seed));
    url.searchParams.set('weather', account.weather);
    url.searchParams.set('time', account.timeOfDay);
    history.replaceState(history.state, '', url);
    this.buildWorld(def, spec, 0);
    this.gear = 1;
    this.raceDistance = 0;
    this.recoveryRaceDistance = 0;
    this.resetNoticeUntil = 0;
    this.recoveryGrace=0;
    this.tutorial = undefined;
    this.race = new RaceSession(def.laps, account.name, def.layoutId ?? def.id, def.closed);
    this.elapsed = 0;
    this.countdownLeft = COUNTDOWN_SECONDS;
    this.goVisibleUntil = 0;
    this.accumulator = 0;
    this.state = 'countdown';
    this.settingsOpen = false;
    this.screens.hide();
    this.overlay.hidden = true;
    this.setHudVisible(true);
    this.tutorialHud.hidden = true;
    this.lapStat.hidden = false;
    this.positionStat.hidden = false;
    this.bestStat.hidden = false;
    this.timeLabel.textContent = def.closed ? '圈速' : '赛段用时';
    this.countdownElement.hidden = false;
    this.countdownElement.textContent = String(COUNTDOWN_SECONDS);
    this.keysClearAndResetClock();
    this.updateHud();
  }

  private restartCurrent(): void {
    if (!this.account) return;
    if (this.state === 'paused' && this.pausedFrom === 'tutorial' && this.tutorial) {
      this.respawnAtStation();
      this.resumeGame();
      return;
    }
    if (this.state === 'paused' && this.pausedFrom === 'countdown' && this.trackDef) {
      this.startRace(this.account, this.spec, this.trackDef, this.seed);
      return;
    }
    if (this.trackDef) this.startRace(this.account, this.spec, this.trackDef, this.seed);
  }

  // ---------- world ----------

  private buildWorld(def: TrackDef, spec: CarSpec, startS: number): void {
    this.clearWorld();
    this.trackDef = def;
    this.spec = spec;
    const track = buildTrack(def);
    this.track = track;
    this.gear = 1;
    this.directionMessageUntil = 0;
    this.minimap.setTrack(track);
    this.mapLegend.hidden = def.id !== CAMPUS_TRACK_ID;
    this.lapLabel.textContent = def.closed ? '圈数' : '赛段';
    this.bestLabel.textContent = def.closed ? '最佳圈' : '最佳用时';
    this.minimapRivals.hidden = def.kind !== 'race';

    const weather = def.kind === 'race' ? this.account?.weather ?? 'clear' : 'clear';
    const timeOfDay = def.kind === 'race' ? this.account?.timeOfDay ?? 'day' : 'day';
    const group = new THREE.Group();
    group.add(createBiomeGround(track) ?? createGround(def.theme.grass));
    const roads=createTrackMeshes(track, weather === 'rain');
    group.add(roads);
    if(def.folds?.length){this.folds=new FoldTrack(track,roads);group.add(this.folds.root);}
    if(def.id==='fold-workshop'){this.shortcuts=new ShortcutCourse(track);group.add(this.shortcuts.root);}
    this.paperInteractions=new PaperInteractions(track,weather==='rain',this.seed);
    group.add(this.paperInteractions.root);
    this.scenery = createScenery(track);
    group.add(this.scenery);
    if (def.kind === 'tutorial') group.add(createTutorialProps(track, TUTORIAL_STATIONS));
    this.obstacleField = new ObstacleField(generateObstacles(track, this.seed));
    group.add(this.obstacleField.root);
    this.rivals = def.kind === 'race' ? createRivals(track, group) : [];
    this.confetti = new Confetti();
    group.add(this.confetti.mesh);
    this.motion = new PaperMotion(weather === 'rain');
    this.motion.setQuality(this.settings.shadowQuality());
    group.add(this.motion.root);
    if (def.id === CAMPUS_TRACK_ID) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute([-1.6,0,1.1,0,0,-2.2,1.6,0,1.1],3));
      this.campusGuide = new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:0xa43b48,side:THREE.DoubleSide,transparent:true,opacity:0.85,depthWrite:false}));
      this.campusGuide.name = 'campus-route-guide'; group.add(this.campusGuide);
    }
    this.speedEffect = this.previousSpeed = this.shakeAmount = this.shakePhase = 0;
    this.clearImpactPose();
    this.collisionCooldown = 0;
    this.handlingPenalty = 0;
    this.cameraShake = 0;

    const car = createCarModel(spec);
    group.add(car.root);
    this.car = car;
    this.contactShadows = [{ model: car, spec }, ...this.rivals].map(({ model, spec }) => {
      const shadow = new ContactShadow(carFootprint(spec));
      group.add(shadow.mesh);
      return { car: model, shadow };
    });
    this.environment = createRaceEnvironment(track, weather, timeOfDay);
    this.environment.setQuality(this.settings.shadowQuality());
    group.add(this.environment.root);
    this.world = group;
    this.scene.add(group);

    this.sky.setPreset(skyPreset(def.theme, weather, timeOfDay));
    this.lighting.setEnvironment(weather, timeOfDay, false);

    let index = track.samples.findIndex((sample) => sample.distance >= startS);
    if (index < 0) index = 0;
    const start = track.samples[index]!;
    const yaw = Math.atan2(-start.tangent.x, -start.tangent.z);
    this.vehicle = createVehicleState(start.position.x, start.position.z, yaw);
    this.vertical = { y: start.position.y, speed: 0, grounded: true };
    this.lastTrackIndex = index;
    this.lastAlongS = start.distance;
    car.root.position.copy(start.position);
    car.root.rotation.order = 'YXZ';
    car.root.rotation.set(Math.asin(start.tangent.y), yaw, 0);
    this.environment.update(car, 0, this.account?.headlights ?? false);

    const weatherLabel = { clear: '晴', rain: '雨', fog: '雾' }[weather];
    const timeLabel = { dawn: '晨', day: '昼', dusk: '昏', night: '夜' }[timeOfDay];
    this.sceneLabel.textContent = def.kind === 'race'
      ? `${def.name.toUpperCase()}${def.layoutName ? ` · ${def.layoutName}` : ''} · ${weatherLabel} · ${timeLabel} · SEED ${this.seed}`
      : def.name.toUpperCase();
    this.cameraMode = 'third';
    this.cameraTarget = 'third';
    this.cameraBlend = 1;
    this.viewLabel.textContent = '追尾';
    this.snapCamera();
  }

  private clearWorld(): void {
    if (this.world) {
      this.scene.remove(this.world);
      disposeScene(this.world);
    }
    this.sky.hide();
    this.world = undefined;
    this.scenery = undefined;
    this.track = undefined;
    this.car = undefined;
    this.race = undefined;
    this.tutorial = undefined;
    this.obstacleField = undefined;
    this.folds = undefined;
    this.shortcuts = undefined;
    this.paperInteractions = undefined;
    this.rivals = [];
    this.contactShadows = [];
    this.confetti = undefined;
    this.motion = undefined;
    this.campusGuide = undefined;
    this.speedLines.update(0,0);
    this.environment = undefined;
    this.cockpit.root.visible = false;
  }

  private placeVehicleAt(distance: number): void {
    if (!this.track) return;
    let index = this.track.samples.findIndex((sample) => sample.distance >= distance);
    if (index < 0) index = 0;
    const sample = this.track.samples[index]!;
    const yaw = Math.atan2(-sample.tangent.x, -sample.tangent.z);
    this.motion?.breakTrail();
    this.vehicle = createVehicleState(sample.position.x, sample.position.z, yaw);
    this.gear = 1;
    this.vertical = { y: sample.position.y, speed: 0, grounded: true };
    this.lastTrackIndex = index;
    this.lastAlongS = sample.distance;
    if (this.car) {
      this.car.root.position.copy(sample.position);
      this.car.root.rotation.set(Math.asin(sample.tangent.y), yaw, 0);
    }
    this.snapCamera();
  }

  private respawnAtStation(): void {
    if (!this.tutorial) return;
    const station = this.tutorial.current;
    if (!station) return;
    this.placeVehicleAt(station.startS ?? Math.max(0, station.activateAt - 3));
    this.tutorial.resetStation(this.telemetry(ZERO_INPUT));
  }

  // ---------- loop ----------

  private readonly frame = (now: number): void => {
    const frameDt = Math.min((now - this.lastFrame) / 1000, MAX_FRAME_DT);
    this.lastFrame = now;
    if (frameDt > 0) this.fps += (1 / frameDt - this.fps) * Math.min(1, frameDt * 6);

    if (this.campusTour) {
      const tour = this.campusTour;
      tour.update(Math.max(0, frameDt));
      if (this.campusTour === tour) tour.render(this.renderer);
      requestAnimationFrame(this.frame);
      return;
    }
    this.handleKeys();

    if (this.effectiveInputMode() === 'hand') {
      this.hand.detect(now);
      if (this.state !== 'racing' && this.state !== 'tutorial') {
        this.hand.update(now);
        this.hand.consumeAction();
      }
    }
    if (this.state === 'countdown') this.tickCountdown(frameDt);
    if (this.state === 'racing' || this.state === 'tutorial') this.tickDrive(frameDt);
    if (this.state === 'racing' || this.state === 'tutorial') this.confetti?.update(frameDt);

    const driving = this.state === 'racing' || this.state === 'tutorial';
    this.folds?.syncVisuals(this.reducedMotion);
    this.shortcuts?.syncVisuals(this.reducedMotion);
    if(driving){
      this.obstacleField?.update(frameDt,this.reducedMotion);
      this.paperInteractions?.update(frameDt,[{x:this.vehicle.x,z:this.vehicle.z,y:this.vertical.y,speed:this.vehicle.speed},...this.rivals.filter(r=>!r.finished).map(r=>({x:r.model.root.position.x,z:r.model.root.position.z,y:r.vertical.y,speed:r.speed}))],this.confetti,this.reducedMotion);
    }
    const acceleration = frameDt > 0 ? (this.vehicle.speed - this.previousSpeed) / frameDt : 0;
    this.previousSpeed = this.vehicle.speed;
    const braking = this.lastInput.brake > 0.12 || this.lastInput.handbrake;
    const feedback = driving && !braking && acceleration >= -1.5 ? speedFeedback(this.vehicle.speed, this.spec.topSpeed / 3.6, acceleration, this.reducedMotion) : 0;
    this.speedEffect = this.reducedMotion || braking ? 0 : THREE.MathUtils.lerp(this.speedEffect, feedback, 1 - Math.exp(-(feedback < this.speedEffect ? 16 : 4) * frameDt));
    this.speedLines.update(driving ? this.speedEffect : 0, frameDt);
    if (this.track && this.state !== 'paused') {
      if (driving && this.motion) for (const rival of this.rivals) {
        if (rival.finished) continue;
        rival.exhaustClock += frameDt;
        if (rival.exhaustClock >= 0.14 && rival.throttle > 0.12) {
          rival.exhaustClock = 0;
          const root = rival.model.root;
          this.motion.emitExhaust(root.position.x,root.position.y,root.position.z,root.rotation.y,rival.throttle);
        }
      }
      this.motion?.update(this.playerTrack(), this.vehicle, this.lastInput, this.vertical.grounded, this.lastTrackIndex, frameDt, driving, false);
    }
    if (this.world) {
      this.updateCamera(frameDt);
      const visualDt = this.state === 'paused' ? 0 : frameDt;
      this.sky.update(visualDt, this.camera, this.renderer);
      this.lighting.updateEnvironment(visualDt);
    }
    if (this.car) this.environment?.update(this.car, this.state === 'paused' ? 0 : frameDt,
      this.account?.headlights ?? false, {
        speed: this.state === 'racing' || this.state === 'tutorial' ? this.vehicle.speed : 0,
        grounded: this.vertical.grounded,
      });
    if (this.track && this.car) {
      if (this.campusGuide) {
        const n=this.track.samples.length-1, ahead=this.lastTrackIndex+Math.max(4,Math.round(23/this.track.length*n));
        const sample=this.track.samples[this.track.def.closed?ahead%n:Math.min(ahead,n)]!;
        this.campusGuide.position.copy(sample.position); this.campusGuide.position.y+=0.11;
        this.campusGuide.rotation.y=Math.atan2(-sample.tangent.x,-sample.tangent.z);
      }
      this.lighting.follow(this.car.root.position);
      if (this.scenery && this.scenery.name.startsWith('biome-')) {
        const sun = this.lighting.sun;
        if (sun.castShadow) {
          sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); sun.shadow.updateMatrices(sun);
        }
        updateBiomeScenery(this.scenery, this.camera, this.car.root.position, this.settings.shadowQuality(),
          this.scene.fog instanceof THREE.Fog ? this.scene.fog.far : 560,
          sun.castShadow ? sun.shadow.getFrustum() : undefined);
      }
      for (const entry of this.contactShadows) {
        const isPlayer = entry.car === this.car;
        const visible = entry.car.root.visible &&
          entry.car.root.position.distanceToSquared(this.car.root.position) < 100 * 100;
        const shadowTrack=isPlayer&&this.shortcuts?.activeKind?this.playerTrack():this.track;
        entry.shadow.update(shadowTrack, entry.car.root.position, entry.car.root.rotation.y,
          this.lighting.contactOpacity, visible, isPlayer ? this.lastTrackIndex : undefined);
      }
    }
    this.updateHud();
    this.updateDebug();
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(this.frame);
  };

  private tickCountdown(frameDt: number): void {
    this.countdownLeft -= frameDt;
    if (this.countdownLeft > 0) {
      this.countdownElement.hidden = false;
      this.countdownElement.textContent = String(Math.ceil(this.countdownLeft));
      return;
    }
    this.state = 'racing';
    this.elapsed = 0;
    this.goVisibleUntil = performance.now() + GO_DISPLAY_MS;
    this.countdownElement.hidden = false;
    this.countdownElement.textContent = 'GO!';
  }

  private tickDrive(frameDt: number): void {
    const keyboard = this.keyboard.update(frameDt);
    const touch = this.touch.update();
    const mode = this.account?.inputMode ?? 'keyboard';
    const useTouch = mode === 'touch';
    const keyboardOverride = this.keyboard.drivingActive;
    const handAvailable = mode === 'hand' && this.hand.available;
    const useHand = handAvailable && !keyboardOverride;
    this.hand.controller.setManualGears(this.state === 'racing' && Boolean(this.account?.manualTransmission));
    const hand = this.hand.update();
    const raw: ControlState = useHand ? hand : useTouch && !this.keyboard.drivingActive ? touch : keyboard;
    if (handAvailable && keyboardOverride) this.hand.controller.suspend();
    if (!handAvailable && this.account?.autoThrottle && this.gear !== REVERSE_GEAR && raw.brake < 0.01) raw.throttle = 1;
    if (useHand) {
      const action = this.hand.consumeAction();
      if (action === 'lights') this.toggleHeadlights();
      if (action === 'gearDown') this.shiftGear(-1);
      if (action === 'gearUp') this.shiftGear(1);
      if (!this.hand.bothLost) this.lostPauseShown = false;
      if (this.hand.bothLost && !this.lostPauseShown) {
        this.lostPauseShown = true;
        this.pauseGame(this.state === 'tutorial' ? 'tutorial' : 'racing');
        return;
      }
    }
    this.lastInput = raw;
    this.accumulator += frameDt;
    let guard = 0;
    while (this.accumulator >= FIXED_DT && guard < 12) {
      this.simulateStep(raw, FIXED_DT);
      this.accumulator -= FIXED_DT;
      guard += 1;
      if (this.state !== 'racing' && this.state !== 'tutorial') break;
    }
    if (this.state === 'racing') this.elapsed += frameDt;
    if (this.state === 'tutorial') this.tutorialElapsed += frameDt;
  }

  private playerTrack():BuiltTrack {
    const track=this.track!;
    const shortcuts=this.shortcuts;
    return shortcuts?.activeKind?{...track,def:{...track.def,width:shortcuts.halfWidth*2},project:(point,hint)=>shortcuts.project(point,hint)}:track;
  }

  /** Physical support is not the scoring projection; open branches and the main
   * bank can overlap at a junction, but the car stays on the rendered upper surface. */
  private roadHeight(x:number,z:number,hint?:number):number{
    const point=this.scratchPosition.set(x,0,z);
    return Math.max(mainRoadSupport(this.track!,point,hint),this.shortcuts?.supportHeight(point)??0);
  }

  private simulateStep(input: ControlState, dt: number): void {
    if (!this.track || !this.car || !this.obstacleField) return;
    const playerTrack=this.playerTrack();
    const halfWidth = playerTrack.def.width / 2;
    if(this.folds && this.state==='racing'){
      const main=!this.shortcuts?.activeKind;
      this.folds.triggerJump(this.lastAlongS,this.vehicle.speed,main);
      this.folds.step(dt,[...(main?[this.lastAlongS]:[]),...this.rivals.filter(r=>!r.finished).map(r=>r.distance)]);
      const p=this.track.project(this.scratchPosition.set(this.vehicle.x,0,this.vehicle.z),this.lastTrackIndex);
      this.shortcuts?.step(dt,p.alongT,main&&Math.hypot(this.vehicle.x-p.position.x,this.vehicle.z-p.position.z)<=this.track.def.width/2,this.vehicle.speed);
    }
    if (this.gear !== REVERSE_GEAR && !(this.state === 'racing' && this.account?.manualTransmission)) {
      this.gear = automaticGear(this.gear,this.vehicle.speed,this.spec.topSpeed/3.6);
    }
    const projectionBefore = playerTrack.project(
      this.scratchPosition.set(this.vehicle.x, 0, this.vehicle.z),
      this.lastTrackIndex,
    );
    this.lastTrackIndex = projectionBefore.index;
    const groundBefore=this.roadHeight(this.vehicle.x,this.vehicle.z,this.lastTrackIndex);
    if(!Number.isFinite(this.vertical.y)||!Number.isFinite(this.vertical.speed)||this.vertical.y<groundBefore-.025||this.vertical.grounded){
      this.vertical={y:groundBefore,speed:Number.isFinite(this.vertical.speed)&&this.vertical.grounded?this.vertical.speed:0,grounded:true};
    }
    this.recoveryGrace=Math.max(0,this.recoveryGrace-dt);
    this.collisionCooldown = Math.max(0, this.collisionCooldown - dt);
    this.handlingPenalty = Math.max(0, this.handlingPenalty - dt);
    this.cameraShake = Math.max(0, this.cameraShake - dt);
    const drivingInput = this.rolloverTime > 0 ? { ...ZERO_INPUT, brake: 1 } : this.handlingPenalty > 0 ? { ...input, steer: input.steer * 0.5 } : input;
    const forwardX = -Math.sin(this.vehicle.yaw);
    const forwardZ = -Math.cos(this.vehicle.yaw);
    const grip = this.state === 'racing' && this.account?.weather === 'rain' ? 0.75 : 1;
    let next = stepVehicle(this.vehicle, drivingInput, this.spec, dt, {
      lateralOffset: projectionBefore.lateralOffset,
      halfWidth,
      slope: this.vertical.grounded
        ? projectionBefore.tangent.y * (forwardX * projectionBefore.tangent.x + forwardZ * projectionBefore.tangent.z)
        : 0,
      grip,
      gear: this.gear,
      airborne: !this.vertical.grounded,
    });
    const projectionNext = playerTrack.project(
      this.scratchPosition.set(next.x, 0, next.z), this.lastTrackIndex,
    );
    const vx = -Math.sin(next.yaw) * next.speed + Math.cos(next.yaw) * next.lateralSpeed;
    const vz = -Math.cos(next.yaw) * next.speed - Math.sin(next.yaw) * next.lateralSpeed;
    const surface = trackSurface(projectionNext, halfWidth, vx, vz);
    const nextHeight=this.roadHeight(next.x,next.z,projectionNext.index);
    this.vertical = stepVertical(this.vertical, nextHeight, surface.speed, dt, Math.hypot(vx, vz));
    if (this.state === 'racing') {
      this.showObstacleImpacts(stepRivals(this.track, this.rivals, this.obstacleField, dt, grip), false);
    }
    const collision = this.obstacleField.collide(next, this.vertical.y);
    next = { ...next, ...collision.body, lateralSpeed: collision.body.lateralSpeed ?? 0 };
    this.showObstacleImpacts(collision.impacts, true);
    for (const rival of this.rivals) {
      if (rival.finished || this.recoveryGrace>0) continue;
      const impact = collideWithRival(this.track, next, this.spec, rival, this.vertical.y);
      next = impact.vehicle;
      if (impact.impactSpeed > 1 && this.collisionCooldown === 0) {
        this.kickImpactPose(impact.impactSpeed, impact.contactX, impact.contactZ);
        this.handlingPenalty = 0.2;
        this.cameraShake = 0.25;
        this.shakeAmount = shakeStrength(impact.impactSpeed);
        this.collisionCooldown = 0.25;
        this.confetti?.burst(impact.contactX, impact.contactZ, impact.impactSpeed, [
          0xf4efe4, this.track.def.theme.accent, rival.spec.bodyColor,
        ], projectionBefore.position.y);
      }
    }
    const branch=this.shortcuts?.advance(this.vehicle,next,this.vertical.y,this.lastTrackIndex,this.confetti);
    if(branch){next=branch.vehicle;if(branch.tear>0&&this.car)paperDamage(this.car).impact(branch.tear*.45,0,1);}
    const projectionAfter = branch?.projection ?? this.track.project(
      this.scratchPosition.set(next.x, 0, next.z),
      this.lastTrackIndex,
    );
    const routeHalfWidth=this.shortcuts?.halfWidth??halfWidth;
    const correctedSurface = trackSurface(projectionAfter, routeHalfWidth, -Math.sin(next.yaw)*next.speed+Math.cos(next.yaw)*next.lateralSpeed, -Math.cos(next.yaw)*next.speed-Math.sin(next.yaw)*next.lateralSpeed);
    const actualHeight=this.roadHeight(next.x,next.z,projectionAfter.index);
    if (this.vertical.grounded || this.vertical.y <= actualHeight+.001 || branch&&branch.vehicle.speed===0&&Math.abs(branch.vehicle.x-this.vehicle.x)+Math.abs(branch.vehicle.z-this.vehicle.z)>.5) {
      this.vertical = { y: actualHeight, speed: correctedSurface.speed, grounded: true };
    }
    this.lastTrackIndex = projectionAfter.index;
    if (this.state === 'racing') {
      let delta = projectionAfter.alongS - this.lastAlongS;
      if (this.track.def.closed) {
        if (delta > this.track.length / 2) delta -= this.track.length;
        if (delta < -this.track.length / 2) delta += this.track.length;
      }
      this.raceDistance += delta;
    }
    this.lastAlongS = projectionAfter.alongS;
    this.vehicle = next;
    if(this.shortcuts?.activeKind||inFoldZone(this.track.def,projectionAfter.alongT,.002))this.motion?.breakTrail();
    else this.motion?.recordTrail(this.track, next, input, this.vertical.grounded, this.lastTrackIndex);

    if (this.state === 'racing' && this.race) {
      const onRoute = branch?.onRoute ?? (Math.abs(projectionAfter.lateralOffset) <= halfWidth + 0.5 &&
        Math.hypot(next.x-projectionAfter.position.x,next.z-projectionAfter.position.z) <= halfWidth + 0.5);
      const update = this.race.update(projectionAfter.alongT, dt, onRoute);
      if(onRoute)this.recoveryRaceDistance=this.raceDistance;
      if (update.finished) {
        this.finishRace();
        return;
      }
    } else if (this.state === 'tutorial' && this.tutorial) {
      const result = this.tutorial.update(this.telemetry(input), dt);
      if (result === 'failed') {
        this.respawnAtStation();
      } else if (result === 'passed' || result === 'skipped') {
        if (this.tutorial.complete) {
          this.finishTutorial();
          return;
        }
        this.updateTutorialHud();
      }
    }

    this.syncCar(dt);
  }

  private showObstacleImpacts(impacts: readonly ObstacleImpact[], player: boolean): void {
    for (const impact of impacts) {
      if (impact.impactSpeed > 2) {
        this.confetti?.burst(impact.contactX, impact.contactZ, impact.impactSpeed, [
          OBSTACLE_COLORS[impact.obstacle.type], 0xf4efe4, 0xc4b493,
        ], impact.obstacle.y);
      }
      if (player && impact.impactSpeed > 1 && this.collisionCooldown === 0) {
        this.kickImpactPose(impact.impactSpeed, impact.contactX, impact.contactZ);
        this.handlingPenalty = impact.destroyed ? 0.12 : 0.4;
        this.cameraShake = 0.25;
        this.shakeAmount = shakeStrength(impact.impactSpeed);
        this.collisionCooldown = 0.25;
      }
    }
  }

  private clearImpactPose(): void {
    this.impactRoll = this.impactPitch = this.impactRollVelocity = this.impactPitchVelocity = this.rolloverTime = 0;
  }

  private kickImpactPose(speed: number, x: number, z: number): void {
    const dx = x - this.vehicle.x, dz = z - this.vehicle.z;
    const side = dx * Math.cos(this.vehicle.yaw) - dz * Math.sin(this.vehicle.yaw);
    const front = -dx * Math.sin(this.vehicle.yaw) - dz * Math.cos(this.vehicle.yaw);
    if(this.car&&this.state==='racing')paperDamage(this.car).impact(speed,side,front);
    this.impactRollVelocity += -Math.sign(side || 1) * Math.min(6, speed * 0.28);
    this.impactPitchVelocity += Math.sign(front || 1) * Math.min(4, speed * 0.16);
    if (this.vertical.grounded && this.rolloverTime === 0 && speed >= 15 && Math.abs(side) > Math.abs(front) * 0.65) {
      this.rolloverTime = 0.9;
      this.rolloverDirection = -Math.sign(side || 1);
    }
  }

  private syncCar(dt: number): void {
    if (!this.car) return;
    const track=this.playerTrack();
    const projection = track.project(
      this.scratchPosition.set(this.vehicle.x, 0, this.vehicle.z), this.lastTrackIndex,
    );
    const pose = roadPose(projection, track.def.width / 2, this.vehicle.yaw);
    this.car.root.position.set(this.vehicle.x, this.vertical.y, this.vehicle.z);
    this.car.root.rotation.y = this.vehicle.yaw;
    this.car.root.rotation.x = this.vertical.grounded
      ? pose.pitch
      : Math.atan2(this.vertical.speed, Math.max(Math.abs(this.vehicle.speed), 1)) * Math.sign(this.vehicle.speed || 1);
    this.car.root.rotation.z = this.vertical.grounded
      ? pose.roll + THREE.MathUtils.clamp(-this.vehicle.steering * this.vehicle.speed * 0.006, -0.12, 0.12)
      : 0;
    this.impactRollVelocity += (-24 * this.impactRoll - 5 * this.impactRollVelocity) * dt;
    this.impactPitchVelocity += (-30 * this.impactPitch - 6 * this.impactPitchVelocity) * dt;
    this.impactRoll += this.impactRollVelocity * dt;
    this.impactPitch += this.impactPitchVelocity * dt;
    this.car.root.rotation.x += THREE.MathUtils.clamp(this.impactPitch,-0.38,0.38);
    this.car.root.rotation.z += THREE.MathUtils.clamp(this.impactRoll,-0.55,0.55);
    if (this.rolloverTime > 0) {
      const progress = 1 - this.rolloverTime / 0.9;
      this.car.root.rotation.z += this.rolloverDirection * Math.PI * 2 * progress;
      this.car.root.position.y += Math.sin(progress * Math.PI) * 0.85;
      this.rolloverTime = Math.max(0, this.rolloverTime - dt);
    }
    if(this.track&&this.rolloverTime===0){
      // Four wheel contacts prevent axle/hood clipping on sharp fold crests and branch merges.
      const hint=this.lastTrackIndex;
      this.car.root.position.y+=wheelSupportLift(this.car.root,this.car.wheels,p=>this.roadHeight(p.x,p.z,hint),this.wheelRadius);
    }
    const spin = (this.vehicle.speed * dt) / this.wheelRadius;
    for (const wheel of this.car.wheels) wheel.rotation.x += spin;
    for (const wheel of this.car.frontWheels) wheel.rotation.y = -this.vehicle.steering * 0.35;
  }

  private finishRace(): void {
    if (!this.race || !this.trackDef || !this.account) return;
    this.hand.disable();
    const snapshot = this.race.snapshot();
    this.mutateAccount({ racesCompleted: this.account.racesCompleted + 1 });
    this.state = 'results';
    this.accumulator = 0;
    this.countdownElement.hidden = true;
    this.setHudVisible(false);
    this.keyboard.clearAll();
    const def = this.trackDef;
    const summary = {
      track: def,
      carName: this.spec.name,
      seed: this.seed,
      laps: def.laps,
      totalTime: snapshot.totalTime,
      penaltyTime: snapshot.penaltyTime,
      splits: snapshot.splitTimes,
      bestLap: snapshot.bestLap,
      previousBest: this.race.previousBest,
      record: snapshot.record,
      position: racePosition(def.laps * this.track!.length, this.rivals),
      entrants: this.rivals.length + 1,
    };
    this.screens.showResults({
      summary,
      onAgain: () => {
        if (this.account) this.startRace(this.account, this.spec, def, this.seed);
      },
      onTrackSelect: () => this.showTrackSelect(),
      onGarage: () => this.showGarage(),
    });
  }

  private finishTutorial(): void {
    if (!this.account) return;
    this.hand.disable();
    this.mutateAccount({ tutorialDone: true });
    this.state = 'tutorial-done';
    this.accumulator = 0;
    this.setHudVisible(false);
    this.keyboard.clearAll();
    const elapsed = this.tutorialElapsed;
    this.screens.showTutorialDone({
      elapsed,
      carName: this.spec.name,
      onContinue: () => this.showTrackSelect(),
    });
  }

  // ---------- pause & keys ----------

  private handleKeys(): void {
    const escape = this.keyboard.consumePressed('Escape');
    if (escape) {
      if (this.settingsOpen) {
        this.closeSettings();
      } else if (this.state === 'paused') {
        this.resumeGame();
      } else if (this.state === 'racing') {
        this.pauseGame('racing');
      } else if (this.state === 'tutorial') {
        this.showTrackSelect();
      }
    }
    if (this.keyboard.consumePressed('F1')) this.debugVisible = !this.debugVisible;
    if (this.keyboard.consumePressed('F2')) this.tutorialDebugVisible = !this.tutorialDebugVisible;
    if (!this.settingsOpen && (this.state === 'racing' || this.state === 'tutorial')) {
      if (this.keyboard.consumePressed('c')) this.toggleCamera();
      if (this.keyboard.consumePressed('t')) this.resetVehicle();
      const reversePressed = this.keyboard.consumePressed('r');
      const legacyReversePressed = this.keyboard.consumePressed('v');
      if (reversePressed || legacyReversePressed) this.toggleDirection();
      if (this.keyboard.consumePressed('m')) this.toggleTransmission();
      if (this.keyboard.consumePressed('l')) this.toggleHeadlights();
      if (this.keyboard.consumePressed('q')) this.shiftGear(-1);
      if (this.keyboard.consumePressed('e')) this.shiftGear(1);
    }
    this.keyboard.clearPressed();
  }

  private pauseGame(from: 'racing' | 'countdown' | 'tutorial'): void {
    this.pausedFrom = from;
    this.state = 'paused';
    this.accumulator = 0;
    this.keyboard.clearAll();
    this.hand.controller.suspend();
    this.overlay.hidden = false;
    requiredElement('#overlay-title').textContent = '暂停';
    requiredElement('#overlay-message').textContent = from === 'tutorial'
      ? '教学进度已冻结。按 Esc 或「继续驾驶」返回。'
      : '按 Esc 继续驾驶。';
    requiredElement('#resume-button').hidden = false;
    requiredElement('#restart-button').hidden = from === 'tutorial';
  }

  private resumeGame(): void {
    if (!this.pausedFrom) return;
    this.state = this.pausedFrom === 'countdown' ? 'countdown' : this.pausedFrom;
    this.pausedFrom = null;
    this.overlay.hidden = true;
    this.accumulator = 0;
    this.lastFrame = performance.now();
    this.keyboard.clearAll();
    this.hand.controller.suspend();
  }

  private toggleCamera(): void {
    this.cameraTarget = this.cameraTarget === 'third' ? 'first' : 'third';
    this.cameraBlend = 0;
  }

  private toggleHeadlights(): void {
    if (!this.account || !this.car) return;
    this.mutateAccount({ headlights: !this.account.headlights });
  }

  private setTransmission(manual: boolean): void {
    this.mutateAccount({ manualTransmission: manual });
    if (this.gear !== REVERSE_GEAR) this.gear = automaticGear(this.gear,this.vehicle.speed,this.spec.topSpeed/3.6);
  }

  private toggleTransmission(): void {
    if (this.state !== 'racing' || !this.account || !this.race) return;
    this.setTransmission(!this.account.manualTransmission);
    this.updateHud();
  }

  private toggleDirection(): void {
    if (this.state !== 'racing' && this.state !== 'tutorial') return;
    const next = selectDirection(this.gear,this.vehicle.speed,this.vertical.grounded);
    if (next === this.gear) { this.directionMessageUntil = performance.now()+1300; return; }
    this.gear = next;
    this.vehicle.speed = 0;
    this.vehicle.lateralSpeed = 0;
    this.vehicle.yawRate = 0;
    // Keep pedal state: a held brake must remain a brake after selecting R.
    this.directionMessageUntil = 0;
    this.motion?.breakTrail();
  }

  private shiftGear(direction: number): void {
    if (this.state !== 'racing' || !this.account?.manualTransmission || this.gear === REVERSE_GEAR) return;
    this.gear = clampNumber(this.gear + direction, 1, MAX_GEAR);
  }

  private resetVehicle(): void {
    if (!this.track || this.settingsOpen || (this.state !== 'racing' && this.state !== 'tutorial')) return;
    const racing = this.state === 'racing' && this.race;
    let projection = racing
      ? this.shortcuts?.resetProjection() ?? recoveryProjection(this.track,racing.recoveryAlongT)
      : this.track.project(this.scratchPosition.set(this.vehicle.x, 0, this.vehicle.z), this.lastTrackIndex);
    let position=projection.position.clone();
    if(racing){
      const reference=recoveryProjection(this.track,racing.recoveryAlongT);
      const blockers=[...(this.obstacleField?.active??[]),...this.rivals.filter(r=>!r.finished).map(r=>({x:r.model.root.position.x,z:r.model.root.position.z,y:r.vertical.y,radius:2.3}))];
      const recovery=chooseRecovery(back=>this.shortcuts?.resetProjection(back)??recoveryProjection(this.track!,Math.max(0,racing.recoveryAlongT-back/this.track!.length)),this.playerTrack().def.width/2,blockers);
      projection=recovery.projection;position=recovery.position;
      if(!racing.penalizeVehicleReset(projection.alongT))return;
      this.shortcuts?.commitRecovery(projection.alongT);
      this.raceDistance=this.recoveryRaceDistance-Math.max(0,reference.alongS-projection.alongS);
      this.recoveryRaceDistance=this.raceDistance;
      this.recoveryGrace=.8;
      this.keyboard.resetSmoothing();
      this.lastInput={...ZERO_INPUT};
      this.resetNoticeUntil=performance.now()+2200;
      this.collisionCooldown=0;
      this.handlingPenalty=0;
      this.cameraShake=0;
      this.shakeAmount=0;
      this.speedEffect=this.previousSpeed=0;
      this.speedLines.update(0,0);
    }
    this.motion?.breakTrail();
    this.clearImpactPose();
    this.gear = 1;
    const yaw = Math.atan2(-projection.tangent.x, -projection.tangent.z);
    this.vehicle = createVehicleState(position.x,position.z,yaw);
    this.vertical = { y: this.roadHeight(position.x,position.z,projection.index), speed: 0, grounded: true };
    this.lastTrackIndex = projection.index;
    this.lastAlongS = projection.alongS;
    if (this.car) {
      this.car.root.position.set(position.x,this.vertical.y,position.z);
      this.car.root.rotation.set(Math.asin(projection.tangent.y), yaw, 0);
      for(const wheel of this.car.frontWheels)wheel.rotation.y=0;
      this.syncCar(0);
    }
    this.snapCamera();
    if (this.tutorial) this.tutorial.resetStation(this.telemetry(ZERO_INPUT));
    if(racing)this.updateHud();
  }

  private keysClearAndResetClock(): void {
    this.keyboard.clearAll();
    this.accumulator = 0;
    this.lastFrame = performance.now();
    this.lastInput = { ...ZERO_INPUT };
  }

  private readonly onVisibilityChange = (): void => {
    if (document.visibilityState !== 'visible') {
      this.keyboard.clearAll();
      if (this.state === 'racing' || this.state === 'tutorial' || this.state === 'countdown') {
        this.pauseGame(this.state);
      }
    }
  };

  // ---------- camera ----------

  private snapCamera(): void {
    const { position, forward } = this.carFrame();
    this.camera.position.copy(position)
      .add(new THREE.Vector3(0, 2.15, 0))
      .addScaledVector(forward, -6.4);
    const lookAt = position.clone().add(new THREE.Vector3(0, 1, 0)).addScaledVector(forward, 6);
    this.smoothedLookAt.copy(lookAt);
    this.camera.lookAt(lookAt);
    this.camera.fov = 62;
    this.camera.updateProjectionMatrix();
  }

  private carFrame(): { position: THREE.Vector3; forward: THREE.Vector3; right: THREE.Vector3 } {
    const position = new THREE.Vector3(this.vehicle.x, this.vertical.y, this.vehicle.z);
    const pitch = (this.car?.root.rotation.x ?? 0) - THREE.MathUtils.clamp(this.impactPitch,-0.38,0.38);
    const forward = new THREE.Vector3(-Math.sin(this.vehicle.yaw) * Math.cos(pitch), Math.sin(pitch),
      -Math.cos(this.vehicle.yaw) * Math.cos(pitch));
    const right = new THREE.Vector3(Math.cos(this.vehicle.yaw), 0, -Math.sin(this.vehicle.yaw));
    return { position, forward, right };
  }

  private updateCamera(dt: number): void {
    const switching = this.cameraBlend < 1;
    if (switching) this.cameraBlend = Math.min(1, this.cameraBlend + dt / 0.3);
    if (this.cameraBlend >= 1) this.cameraMode = this.cameraTarget;
    this.cockpit.root.visible = this.cameraMode === 'first' && this.cameraTarget === 'first';
    this.cockpit.wheel.rotation.z = -this.lastInput.steer * Math.PI * 2 / 3;
    if (this.car) this.car.root.visible = this.cameraMode !== 'first';

    const { position, forward, right } = this.carFrame();
    const thirdPosition = position.clone()
      .add(new THREE.Vector3(0, 2.15, 0))
      .addScaledVector(forward, -6.4);
    const driftOffset = this.reducedMotion || !this.vertical.grounded ? 0 : THREE.MathUtils.clamp(this.vehicle.lateralSpeed*0.045,-0.32,0.32);
    thirdPosition.addScaledVector(right,-driftOffset);
    const thirdLook = position.clone().add(new THREE.Vector3(0, 1, 0)).addScaledVector(forward, 6).addScaledVector(right,driftOffset*0.65);
    const firstPosition = position.clone().add(new THREE.Vector3(0, 1.12, 0)).addScaledVector(forward, 0.35);
    const firstLook = firstPosition.clone().addScaledVector(forward, 10);
    const targetFirst = this.cameraTarget === 'first';
    this.viewLabel.textContent = targetFirst ? '座舱' : '追尾';
    this.wheelWidget.hidden = targetFirst && this.effectiveInputMode() !== 'touch';

    if (switching && this.cameraMode !== this.cameraTarget) {
      const fromPosition = this.cameraMode === 'first' ? firstPosition : thirdPosition;
      const toPosition = targetFirst ? firstPosition : thirdPosition;
      const fromLook = this.cameraMode === 'first' ? firstLook : thirdLook;
      const toLook = targetFirst ? firstLook : thirdLook;
      const t = easeInOutCubic(this.cameraBlend);
      this.desiredCamera.copy(fromPosition).lerp(toPosition, t);
      this.desiredLookAt.copy(fromLook).lerp(toLook, t);
    } else {
      this.desiredCamera.copy(targetFirst ? firstPosition : thirdPosition);
      this.desiredLookAt.copy(targetFirst ? firstLook : thirdLook);
    }

    this.desiredCamera.y = Math.max(this.desiredCamera.y, 0.8);
    if (this.cameraTarget === 'third') {
      this.targetCameraPosition.copy(this.desiredCamera);
      this.targetLookAt.copy(this.desiredLookAt);
      this.camera.position.lerp(this.targetCameraPosition, 1 - Math.exp(-8 * dt));
      this.smoothedLookAt.lerp(this.targetLookAt, 1 - Math.exp(-12 * dt));
      this.camera.lookAt(this.smoothedLookAt);
      this.camera.fov = 62;
    } else {
      this.camera.position.lerp(this.desiredCamera, 1 - Math.exp(-18 * dt));
      this.camera.fov = 70;
      this.camera.lookAt(this.desiredLookAt);
      this.smoothedLookAt.copy(this.desiredLookAt);
    }
    if (!this.reducedMotion && this.cameraShake > 0 && this.state !== 'paused') {
      this.shakePhase += dt * 48;
      const intensity = 0.055 * this.shakeAmount * (this.cameraShake / 0.25) ** 2;
      this.camera.position.x += Math.sin(this.shakePhase) * intensity;
      this.camera.position.y = Math.max(0.8, this.camera.position.y + Math.sin(this.shakePhase * 1.3) * intensity);
    }
    this.camera.updateProjectionMatrix();
  }

  // ---------- HUD & debug ----------

  private setHudVisible(visible: boolean): void {
    this.hud.hidden = !visible;
    if (!visible) this.speedLines.update(0,0);
    if (!visible) {
      this.countdownElement.hidden = true;
      this.debugElement.hidden = true;
      this.tutorialDebugElement.hidden = true;
    }
  }

  private updateTutorialHud(): void {
    if (!this.tutorial) return;
    this.tutorialStepElement.textContent = this.tutorial.complete
      ? '教学 8 / 8'
      : `教学 ${this.tutorial.stepNumber} / ${this.tutorial.totalStations}`;
    this.refreshTutorialMessage();
    const ratio = this.tutorial.complete ? 1 : (this.tutorial.stepNumber - 1) / this.tutorial.totalStations;
    this.tutorialProgressBar.style.width = `${Math.round(ratio * 100)}%`;
  }

  private refreshTutorialMessage(): void {
    if (!this.tutorial || this.tutorialMessageElement.dataset.status) return;
    const station = this.tutorial.current;
    if (!station) {
      this.tutorialMessageElement.textContent = '全部站点已完成';
      return;
    }
    const remaining = station.activateAt - this.lastAlongS;
    this.tutorialMessageElement.textContent = remaining > 3
      ? `前往第 ${station.id} 站（${station.title}）· 还有 ${Math.round(remaining)} m`
      : station.hint;
  }

  private updateHud(): void {
    if (this.state === 'login' || this.state === 'garage' || this.state === 'track-select'
      || this.state === 'results' || this.state === 'prompt' || this.state === 'tutorial-done') {
      return;
    }
    this.speedElement.textContent = String(Math.round(Math.abs(this.vehicle.speed) * 3.6));
    const resetButton=requiredElement<HTMLButtonElement>('#vehicle-reset-button');
    resetButton.hidden=!this.race;
    resetButton.disabled=this.state!=='racing'||this.settingsOpen;
    const foldNotice=requiredElement('#fold-notice');
    const shortcutMessage=this.shortcuts?.message(this.lastAlongS/(this.track?.length??1))??'';
    const foldMessage=this.race&&performance.now()<this.resetNoticeUntil?`车辆已复位 · 罚时 +${VEHICLE_RESET_PENALTY}s`:shortcutMessage||this.folds?.message(this.lastAlongS)||'';
    foldNotice.hidden=!foldMessage;foldNotice.textContent=foldMessage;
    const damage=requiredElement('#paper-damage');
    const damageAmount=this.car&&this.race?paperDamage(this.car).amount:0;
    damage.hidden=damageAmount<.01;damage.textContent='折痕损伤 '+Math.round(damageAmount*100)+'%';
    const headlights = this.account?.headlights ?? false;
    this.lightsButton.textContent = `车灯 ${headlights ? '开' : '关'}`;
    this.lightsButton.setAttribute('aria-pressed', String(headlights));
    this.gearControls.hidden = false;
    const manual = Boolean(this.race && this.account?.manualTransmission);
    const reverse = this.gear === REVERSE_GEAR;
    this.gearDisplay.textContent = reverse ? 'R' : String(this.gear);
    this.gearDisplay.setAttribute('aria-label', reverse ? '当前倒车挡' : `当前前进 ${this.gear} 挡`);
    this.gearControls.dataset.gear = reverse ? 'reverse' : 'forward';
    this.gearControls.dataset.mode = manual ? 'manual' : 'auto';
    requiredElement('#gear-mode').textContent = reverse ? '倒车挡' : manual ? '手动挡 MT' : '自动挡 AT';
    requiredElement<HTMLButtonElement>('#gear-down').disabled = this.state !== 'racing' || !manual || reverse || this.gear <= 1;
    requiredElement<HTMLButtonElement>('#gear-up').disabled = this.state !== 'racing' || !manual || reverse || this.gear >= MAX_GEAR;
    this.directionButton.textContent = performance.now() < this.directionMessageUntil ? '请先停稳' : '切换方向 · R';
    const transmission = requiredElement<HTMLButtonElement>('#transmission-button');
    transmission.textContent = manual ? '切换自动 · M' : '切换手动 · M';
    transmission.setAttribute('aria-pressed',String(manual));
    transmission.disabled = this.state !== 'racing' || !this.race;
    transmission.title = '比赛中切换自动挡/手动挡（M）';
    this.directionButton.setAttribute('aria-pressed',String(reverse));
    this.directionButton.title = Math.abs(this.vehicle.speed)>DIRECTION_SHIFT_SPEED ? '停稳后切换方向' : '切换前进与倒车挡';
    this.directionButton.disabled = this.state !== 'racing' && this.state !== 'tutorial';
    const angle = driftAngle(this.vehicle);
    const drifting = this.vertical.grounded && this.vehicle.speed > 4 && angle >= 7;
    this.driftIndicator.hidden = !drifting || (this.state !== 'racing' && this.state !== 'tutorial');
    this.driftAngleElement.textContent = `${Math.round(angle)}°`;
    this.driftMeter.style.width = `${Math.min(100,angle/30*100)}%`;
    const progress = this.track && this.race ? THREE.MathUtils.clamp(this.raceDistance/(this.track.length*this.track.def.laps),0,1) : 0;
    this.driveProgress.style.width = `${progress*100}%`;
    this.driveProgressLabel.textContent = `${Math.round(progress*100)}%`;
    requiredElement('#race-progress').hidden = !this.race;
    this.minimap.draw(this.vehicle, this.rivals
      .filter((rival) => !rival.finished)
      .map((rival) => ({ x: rival.model.root.position.x, z: rival.model.root.position.z })),this.shortcuts?.mapRoutes);
    requiredElement('#drift-pedal').classList.toggle('active',this.lastInput.handbrake);
    this.throttleBar.style.height = `${Math.round(this.lastInput.throttle * 100)}%`;
    this.brakeBar.style.height = `${Math.round(this.lastInput.brake * 100)}%`;
    const gestureMode = this.effectiveInputMode() === 'hand';
    this.gestureToggle.textContent = gestureMode ? '关闭手势' : '开启手势';
    this.gestureToggle.setAttribute('aria-pressed', String(gestureMode));
    this.gestureHud.hidden = !gestureMode;
    if (gestureMode) {
      this.gestureStatus.textContent = `手势 · ${this.hand.status}`;
      const stage = this.hand.setupStage;
      this.gestureHud.dataset.stage = stage;
      this.calibrateButton.textContent = stage === 'neutral' ? '记录中立' : stage === 'travel' ? '完成标定' : '重新记录中立';
      this.calibrateButton.disabled = !this.hand.available;
      if (!this.gestureInstructions.textContent?.startsWith('请先') &&
        !this.gestureInstructions.textContent?.startsWith('请将')) {
        this.gestureInstructions.textContent = stage === 'neutral'
          ? '张开双手，放在舒适位置，点击记录中立。'
          : stage === 'travel'
            ? '左手左右移动，右手上下移动到舒适极限，再回中立点击完成。'
            : this.state === 'racing' && this.account?.manualTransmission
              ? '右手移到中立右侧仪表区：上车灯 / 中降挡 / 下升挡；停留后捏合。'
              : '右手移到中立右侧仪表区上部：停留后捏合切换车灯。';
      }
      const steer = this.lastInput.steer;
      this.gestureSteer.style.left = `${50 + Math.min(0, steer) * 50}%`;
      this.gestureSteer.style.width = `${Math.abs(steer) * 50}%`;
      const armed = this.hand.armedAction;
      const labels = { lights: '车灯', gearDown: '降挡', gearUp: '升挡' };
      this.gestureDetails.textContent = `油门 ${Math.round(this.lastInput.throttle * 100)}% · 刹车 ${Math.round(this.lastInput.brake * 100)}% · 手刹 ${this.lastInput.handbrake ? '开' : '关'} · 已锁定 ${armed ? labels[armed] : '无'} · 车灯 ${headlights ? '开' : '关'} · ${reverse ? 'R 倒挡' : `${this.gear} 挡`}`;
    }
    this.wheelVisual.style.transform = `rotate(${this.lastInput.steer * 90}deg)`;
    this.inputStatus.textContent = this.lastInput.steerSource === 'hand' ||
      (this.effectiveInputMode() === 'hand' && this.lastInput.steerSource !== 'keyboard')
      ? `手势 · ${this.hand.status}`
      : this.lastInput.steerSource === 'touch' ? '触屏' : '键盘';
    const help = this.effectiveInputMode() === 'hand'
      ? '左手左右转向；右手上油门、下刹车、握拳手刹。按驾驶键可独占接管；切换按钮返回键盘。R 或 R/D 按钮切换倒挡，M 自动/手动，T 复位（竞赛 +5s），C 视角，L 车灯，Q/E 换挡，Esc 暂停。'
      : 'W / ↑ 油门　S / ↓ 刹车　R 前进/倒挡　A / D 转向　Space 漂移　M 自动/手动　Q / E 换挡　L 车灯　C 视角　T 复位（竞赛 +5s）　Esc 暂停';
    if (this.helpElement.textContent !== help) this.helpElement.textContent = help;
    this.handPointsElement.replaceChildren(...this.hand.handPoints.map((point) => {
      const marker = document.createElement('i');
      marker.style.left = `${point.x * 100}%`;
      marker.style.top = `${point.y * 100}%`;
      return marker;
    }));

    if (this.state === 'countdown' || this.state === 'racing' || this.state === 'paused') {
      if (this.race) {
        const snapshot = this.race.snapshot();
        this.lapElement.textContent = `${Math.min(snapshot.lap, this.race.laps)} / ${this.race.laps}`;
        if (this.track) {
          this.positionElement.textContent = `${racePosition(this.raceDistance, this.rivals)} / ${this.rivals.length + 1}`;
        }
        this.timeElement.textContent = formatTime(snapshot.lapTime);
        const penalty = requiredElement('#race-penalty');
        penalty.hidden = snapshot.offRouteTime === 0 && snapshot.penaltyTime === 0;
        penalty.textContent = snapshot.offRouteTime > 1 ? `离开赛道 · 罚时 +${snapshot.penaltyTime.toFixed(1)}s` : snapshot.offRouteTime > 0 ? `返回赛道 · ${Math.max(0,1-snapshot.offRouteTime).toFixed(1)}s` : `累计罚时 +${snapshot.penaltyTime.toFixed(1)}s`;
        this.bestLapElement.textContent = formatTime(snapshot.bestLap);
      }
    } else if (this.state === 'tutorial') {
      requiredElement('#race-penalty').hidden = true;
      this.timeElement.textContent = formatTime(this.tutorialElapsed);
      this.refreshTutorialMessage();
      this.tutorialProgressBar.style.width = `${Math.round(
        ((this.tutorial?.stepNumber ?? 1) - 1) / (this.tutorial?.totalStations ?? 8) * 100,
      )}%`;
    }

    if (performance.now() > this.goVisibleUntil && this.countdownElement.textContent === 'GO!') {
      this.countdownElement.hidden = true;
    }
  }

  private updateDebug(): void {
    this.debugElement.hidden = !this.debugVisible;
    if (this.debugVisible) {
      this.debugElement.textContent = [
        `FPS ${this.fps.toFixed(0)}  state ${this.state}`,
        `speed ${this.vehicle.speed.toFixed(1)} m/s`,
        `steer ${this.lastInput.steer.toFixed(2)}  throttle ${this.lastInput.throttle.toFixed(2)}`,
        `brake ${this.lastInput.brake.toFixed(2)}  handbrake ${this.lastInput.handbrake}`,
        `input ${this.lastInput.steerSource ?? this.effectiveInputMode()}  camera ${this.cameraMode}`,
        `seed ${this.seed}  shadows ${this.settings.shadowQuality()}`,
      ].join('\n');
    }

    this.tutorialDebugElement.hidden = !this.tutorialDebugVisible || !this.tutorial || !this.track;
    if (this.tutorialDebugElement.hidden || !this.tutorial || !this.track) return;
    const station = this.tutorial.current;
    if (!station) return;
    const projection = this.track.project(this.scratchPosition.set(this.vehicle.x, 0, this.vehicle.z), this.lastTrackIndex);
    this.tutorialDebugElement.textContent = [
      `站 ${this.tutorial.stepNumber}/${this.tutorial.totalStations} · ${station.title}`,
      `speed ${this.vehicle.speed.toFixed(2)} m/s  |v| ${Math.abs(this.vehicle.speed).toFixed(2)}`,
      `alongS ${projection.alongS.toFixed(1)}  lateral ${projection.lateralOffset.toFixed(2)}`,
      `yaw ${this.vehicle.yaw.toFixed(3)}  camera ${this.cameraMode}  input ${this.effectiveInputMode()}`,
      `throttle ${this.lastInput.throttle.toFixed(2)}  brake ${this.lastInput.brake.toFixed(2)}  hand ${this.lastInput.handbrake}`,
      '阈值：',
      ...station.thresholds.map((line) => `· ${line}`),
      `本站耗时 ${this.tutorial.stationTime.toFixed(2)} s`,
    ].join('\n');
  }

  private effectiveInputMode(): InputMode {
    return this.account?.inputMode ?? 'keyboard';
  }

  private telemetry(input: ControlState): TutorialTelemetry {
    const projection = this.track
      ? this.track.project(this.scratchPosition.set(this.vehicle.x, 0, this.vehicle.z), this.lastTrackIndex)
      : { alongS: 0, lateralOffset: 0 };
    return {
      speed: this.vehicle.speed,
      alongS: projection.alongS,
      lateralOffset: projection.lateralOffset,
      throttle: input.throttle,
      brake: input.brake,
      handbrake: input.handbrake,
      steer: input.steer,
      yaw: this.vehicle.yaw,
      cameraMode: this.cameraMode,
      inputMode: this.effectiveInputMode(),
      collidedThisFrame: false,
    };
  }

  private showBanner(message: string, type: 'success' | 'warning'): void {
    this.tutorialMessageElement.textContent = message;
    this.tutorialMessageElement.dataset.status = type;
    window.setTimeout(() => {
      this.tutorialMessageElement.dataset.status = '';
      this.refreshTutorialMessage();
    }, 1200);
  }

  private readonly resize = (): void => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  };
}

function requiredElement<T extends HTMLElement = HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing required UI element: ${selector}`);
  return element;
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.trunc(value)));
}

function easeInOutCubic(value: number): number {
  return value < 0.5 ? 4 * value * value * value : 1 - Math.pow(-2 * value + 2, 3) / 2;
}

