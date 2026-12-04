import type { TutorialStation } from '../world/TutorialData';
import { TUTORIAL_STATIONS } from '../world/TutorialData';

export type CameraMode = 'third' | 'first';
export type TutorialInputMode = 'keyboard' | 'hand' | 'touch';

export type TutorialTelemetry = {
  speed: number;
  alongS: number;
  lateralOffset: number;
  throttle: number;
  brake: number;
  handbrake: boolean;
  steer?: number;
  yaw?: number;
  cameraMode?: CameraMode;
  inputMode?: TutorialInputMode;
  collidedThisFrame?: boolean;
};

export type TutorialContext = {
  activeTime: number;
  initialSpeed: number;
  stopDuration: number;
  previousAlongS: number;
  brakedDuringCoast: boolean;
  gateCrossed: number;
  yawTotal: number;
  yawPrev: number | null;
  handbrakeSeen: boolean;
  cameraPhase: 0 | 1 | 2;
  steerHold: number;
  coastStarted: boolean;
};

export type StationResult = 'idle' | 'active' | 'passed' | 'failed' | 'skipped';

const HANDBRAKE_TURN_RAD = (150 * Math.PI) / 180;
const HAND_STEER_HOLD_S = 3;
const COAST_FAIL_WINDOW = 1.5;
const COAST_DROP = 3;

export function wrapToPi(angle: number): number {
  let value = angle;
  while (value > Math.PI) value -= Math.PI * 2;
  while (value < -Math.PI) value += Math.PI * 2;
  return value;
}

export function createTutorialContext(telemetry: TutorialTelemetry): TutorialContext {
  return {
    activeTime: 0,
    initialSpeed: Math.abs(telemetry.speed),
    stopDuration: 0,
    previousAlongS: telemetry.alongS,
    brakedDuringCoast: false,
    gateCrossed: 0,
    yawTotal: 0,
    yawPrev: telemetry.yaw ?? null,
    handbrakeSeen: false,
    cameraPhase: 0,
    steerHold: 0,
    coastStarted: false,
  };
}

function crossedGate(previous: number, current: number, target: number): boolean {
  return (previous < target && current >= target) || (previous > target && current <= target);
}

export function evaluateStation(
  station: TutorialStation,
  telemetry: TutorialTelemetry,
  dt: number,
  context: TutorialContext,
): StationResult {
  const speed = Math.abs(telemetry.speed);

  switch (station.id) {
    case 1: {
      const target = station.targetS ?? 30;
      if (crossedGate(context.previousAlongS, telemetry.alongS, target)) {
        return speed >= 11 ? 'passed' : 'failed';
      }
      return telemetry.alongS >= target ? 'failed' : 'active';
    }

    case 2: {
      if (telemetry.throttle > 0.01) {
        context.coastStarted = false;
        context.activeTime = 0;
        return 'active';
      }
      if (!context.coastStarted) {
        context.coastStarted = true;
        context.initialSpeed = speed;
        context.activeTime = 0;
        context.brakedDuringCoast = false;
      }
      if (telemetry.brake > 0.01 || telemetry.handbrake) context.brakedDuringCoast = true;
      if (context.brakedDuringCoast) return 'failed';
      context.activeTime += dt;
      if (context.initialSpeed - speed >= COAST_DROP) return 'passed';
      if (context.activeTime > COAST_FAIL_WINDOW && context.initialSpeed > 0.5) return 'failed';
      return 'active';
    }

    case 3: {
      const zoneStart = station.targetS ?? 100;
      const zoneEnd = station.parkingEnd ?? zoneStart + 25;
      const inParkingArea = telemetry.alongS >= zoneStart &&
        telemetry.alongS <= zoneEnd &&
        Math.abs(telemetry.lateralOffset) <= 5;
      // Small negative speed is allowed so holding S straight into reverse still counts as stopped.
      const stopped = telemetry.speed < 0.3 && telemetry.speed > -2.5;
      context.stopDuration = inParkingArea && stopped ? context.stopDuration + dt : 0;
      if (context.stopDuration >= 0.5 - 1e-9) return 'passed';
      if (telemetry.alongS > zoneEnd) return 'failed';
      return inParkingArea ? 'active' : 'idle';
    }

    case 4: {
      const target = station.targetS ?? 96;
      if (crossedGate(context.previousAlongS, telemetry.alongS, target)) {
        return telemetry.speed <= -2 ? 'passed' : 'failed';
      }
      return telemetry.alongS < target - 30 ? 'failed' : 'active';
    }

    case 5: {
      const gates = station.gates ?? [];
      if (telemetry.collidedThisFrame) return 'failed';
      const gate = gates[context.gateCrossed];
      if (gate && crossedGate(context.previousAlongS, telemetry.alongS, gate.s)) {
        if (Math.abs(telemetry.lateralOffset - gate.offset) > 3.2) return 'failed';
        context.gateCrossed += 1;
      }
      return context.gateCrossed >= gates.length ? 'passed' : 'active';
    }

    case 6: {
      const yaw = telemetry.yaw ?? 0;
      if (context.yawPrev === null) context.yawPrev = yaw;
      context.yawTotal += Math.abs(wrapToPi(yaw - context.yawPrev));
      context.yawPrev = yaw;
      if (telemetry.handbrake) context.handbrakeSeen = true;
      return context.yawTotal >= HANDBRAKE_TURN_RAD && context.handbrakeSeen ? 'passed' : 'active';
    }

    case 7: {
      const mode = telemetry.cameraMode ?? 'third';
      if (context.cameraPhase === 0 && mode === 'third') context.cameraPhase = 1;
      else if (context.cameraPhase === 1 && mode === 'first') context.cameraPhase = 2;
      else if (context.cameraPhase === 2 && mode === 'third') return 'passed';
      return 'active';
    }

    case 8: {
      if (telemetry.inputMode !== 'hand') return 'skipped';
      if (Math.abs(telemetry.steer ?? 0) > 0.3) context.steerHold += dt;
      else context.steerHold = 0;
      return context.steerHold >= HAND_STEER_HOLD_S ? 'passed' : 'active';
    }

    default:
      return 'active';
  }
}

export class TutorialDirector {
  private index: number;
  private context: TutorialContext;
  private stationActive = false;
  private stationElapsed = 0;
  complete = false;
  onResult?: (station: TutorialStation, result: StationResult) => void;

  constructor(
    telemetry: TutorialTelemetry,
    startStep = 1,
    private readonly stations = TUTORIAL_STATIONS,
  ) {
    this.index = Math.max(0, Math.min(stations.length - 1, startStep - 1));
    this.context = createTutorialContext(telemetry);
  }

  get current(): TutorialStation | undefined {
    return this.stations[this.index];
  }

  get stepNumber(): number {
    return this.index + 1;
  }

  get totalStations(): number {
    return this.stations.length;
  }

  get stationTime(): number {
    return this.stationElapsed;
  }

  get progress(): number {
    return this.complete ? 1 : this.index / this.stations.length;
  }

  update(telemetry: TutorialTelemetry, dt: number): StationResult {
    const station = this.current;
    if (!station || this.complete) return 'idle';

    if (!this.stationActive) {
      if (telemetry.alongS < station.activateAt) return 'idle';
      this.context = createTutorialContext(telemetry);
      this.stationActive = true;
      this.stationElapsed = 0;
    }

    // A teleport (respawn / reset) must not be mistaken for crossing a gate.
    if (Math.abs(telemetry.alongS - this.context.previousAlongS) > 25) {
      this.context = createTutorialContext(telemetry);
      return 'active';
    }

    this.stationElapsed += dt;
    const result = evaluateStation(station, telemetry, dt, this.context);
    this.context.previousAlongS = telemetry.alongS;

    if (result === 'passed' || result === 'skipped') {
      this.onResult?.(station, result);
      this.index += 1;
      this.complete = this.index >= this.stations.length;
      this.stationActive = false;
      this.stationElapsed = 0;
      if (!this.complete) this.context = createTutorialContext(telemetry);
    } else if (result === 'failed') {
      this.context = createTutorialContext(telemetry);
      this.onResult?.(station, result);
    }
    return result;
  }

  resetStation(telemetry: TutorialTelemetry): void {
    this.context = createTutorialContext(telemetry);
    this.stationActive = false;
    this.stationElapsed = 0;
  }

  restart(telemetry: TutorialTelemetry, startStep = 1): void {
    this.index = Math.max(0, Math.min(this.stations.length - 1, startStep - 1));
    this.context = createTutorialContext(telemetry);
    this.stationActive = false;
    this.stationElapsed = 0;
    this.complete = false;
  }
}
