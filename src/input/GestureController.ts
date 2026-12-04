import { clamp, remapDeadzone, type HandPoint } from './steeringMath';
import type { ControlState } from '../vehicle/Vehicle';

export type TrackedHand = { palm: HandPoint; fist: boolean; pinch: boolean; open: boolean };
export type HandFrame = { left?: TrackedHand; right?: TrackedHand };
export type DashboardAction = 'lights' | 'gearDown' | 'gearUp';

export type GestureOptions = {
  lossGraceMs: number;
  bothLostMs: number;
  dwellMs: number;
  smoothingMs: number;
  deadzone: number;
  sensitivity: number;
};

export const DEFAULT_GESTURE_OPTIONS: GestureOptions = {
  lossGraceMs: 180, bothLostMs: 2000, dwellMs: 450,
  smoothingMs: 70, deadzone: 0.12, sensitivity: 1,
};

type Calibration = {
  left: HandPoint; right: HandPoint;
  leftMin: number; leftMax: number; rightMin: number; rightMax: number;
};

export class GestureController {
  readonly options: GestureOptions;
  private calibration?: Calibration;
  private setup: 'neutral' | 'travel' | 'ready' = 'neutral';
  private frame: HandFrame = {};
  private lastLeft = -Infinity;
  private lastRight = -Infinity;
  private lastUpdate = -Infinity;
  private started = -Infinity;
  private steer = 0;
  private throttle = 0;
  private brake = 0;
  private handbrake = false;
  private pedalLocked = true;
  private dashboard = false;
  private hover?: DashboardAction;
  private hoverSince = 0;
  private armed?: DashboardAction;
  private pinchWasDown = false;
  private pinchReady = false;
  private action?: DashboardAction;
  private manualGears = false;

  constructor(options: Partial<GestureOptions> = {}) {
    this.options = { ...DEFAULT_GESTURE_OPTIONS, ...options };
  }

  get setupStage(): 'neutral' | 'travel' | 'ready' { return this.setup; }
  get armedAction(): DashboardAction | undefined { return this.armed; }
  get inDashboard(): boolean { return this.dashboard; }
  get leftVisible(): boolean { return Boolean(this.frame.left) && this.lastUpdate - this.lastLeft <= this.options.lossGraceMs; }
  get rightVisible(): boolean { return Boolean(this.frame.right) && this.lastUpdate - this.lastRight <= this.options.lossGraceMs; }
  get bothLost(): boolean {
    return this.setup === 'ready' && Number.isFinite(this.started) &&
      this.lastUpdate - Math.max(this.started, this.lastLeft, this.lastRight) > this.options.bothLostMs;
  }

  reset(): void {
    this.calibration = undefined;
    this.setup = 'neutral';
    this.frame = {};
    this.lastLeft = this.lastRight = this.lastUpdate = this.started = -Infinity;
    this.steer = this.throttle = this.brake = 0;
    this.handbrake = false;
    this.pedalLocked = true;
    this.clearDashboard();
  }

  calibrate(): boolean {
    const { left, right } = this.frame;
    if (!left || !right || !left.open || !right.open || left.pinch || right.pinch ||
      this.lastUpdate - Math.min(this.lastLeft, this.lastRight) > this.options.lossGraceMs ||
      (this.setup !== 'travel' && right.palm.x > 0.8)) return false;
    if (this.setup !== 'travel') {
      this.calibration = {
        left: { ...left.palm }, right: { ...right.palm },
        leftMin: left.palm.x, leftMax: left.palm.x,
        rightMin: right.palm.y, rightMax: right.palm.y,
      };
      this.setup = 'travel';
      this.steer = this.throttle = this.brake = 0;
      this.handbrake = false;
      this.pedalLocked = true;
      this.clearDashboard();
      return true;
    }
    const c = this.calibration!;
    if (c.left.x - c.leftMin < 0.04 || c.leftMax - c.left.x < 0.04 ||
      c.right.y - c.rightMin < 0.04 || c.rightMax - c.right.y < 0.04) return false;
    this.setup = 'ready';
    this.pedalLocked = true;
    return true;
  }

  ingest(frame: HandFrame, now: number): void {
    this.frame = frame;
    if (!Number.isFinite(this.started)) this.started = now;
    if (frame.left) this.lastLeft = now;
    if (frame.right) {
      if (now - this.lastRight > this.options.lossGraceMs) {
        this.throttle = this.brake = 0;
        this.handbrake = false;
        this.pedalLocked = true;
        this.clearDashboard();
      }
      this.lastRight = now;
    }
    const c = this.calibration;
    if (this.setup === 'travel' && c) {
      if (frame.left) {
        c.leftMin = Math.min(c.leftMin, frame.left.palm.x);
        c.leftMax = Math.max(c.leftMax, frame.left.palm.x);
      }

      if (frame.right) {
        c.rightMin = Math.min(c.rightMin, frame.right.palm.y);
        c.rightMax = Math.max(c.rightMax, frame.right.palm.y);
      }
    }
  }

  invalidate(left: boolean, right: boolean): void {
    if (left) this.lastLeft = -Infinity;
    if (right) this.lastRight = -Infinity;
  }

  setManualGears(enabled: boolean): void {
    if (this.manualGears !== enabled) {
      this.clearDashboard();
      this.manualGears = enabled;
    }
  }

  suspend(): void {
    this.steer = this.throttle = this.brake = 0;
    this.handbrake = false;
    this.pedalLocked = true;
    this.clearDashboard();
  }

  update(now: number): ControlState {
    const dt = Number.isFinite(this.lastUpdate) ? clamp(now - this.lastUpdate, 0, 100) : 33;
    this.lastUpdate = now;
    const leftValid = now - this.lastLeft <= this.options.lossGraceMs;
    const rightValid = now - this.lastRight <= this.options.lossGraceMs;
    const c = this.calibration;
    if (this.setup !== 'ready' || !c) {
      this.steer = this.throttle = this.brake = 0;
      this.handbrake = false;
      return this.output();
    }
    const left = leftValid ? this.frame.left : undefined;
    if (left) {
      const displacement = left.palm.x - c.left.x;
      const travel = displacement < 0 ? c.left.x - c.leftMin : c.leftMax - c.left.x;
      const target = remapDeadzone(displacement / travel * this.options.sensitivity, this.options.deadzone);
      this.steer += (target - this.steer) * (1 - Math.exp(-dt / this.options.smoothingMs));
    } else if (!leftValid) {
      this.steer *= Math.exp(-dt / 120);
      if (Math.abs(this.steer) < 0.001) this.steer = 0;
    }
    const right = rightValid ? this.frame.right : undefined;
    if (right) this.updateRight(right, c, now, dt);
    else {
      if (this.dashboard || this.armed) this.clearDashboard();
      if (rightValid) return this.output();
      this.throttle = this.brake = 0;
      this.handbrake = false;
      this.pedalLocked = true;
      this.clearDashboard();
    }
    return this.output();
  }

  consumeAction(): DashboardAction | undefined {
    const result = this.action;
    this.action = undefined;
    return result;
  }

  private updateRight(right: TrackedHand, c: Calibration, now: number, dt: number): void {
    const dashboard = right.palm.x > c.right.x + 0.16;
    if (dashboard) {
      this.dashboard = true;
      this.pedalLocked = true;
      this.throttle = this.brake = 0;
      this.handbrake = false;
      const control: DashboardAction = right.palm.y < 1 / 3 ? 'lights' :
        right.palm.y < 2 / 3 ? 'gearDown' : 'gearUp';
      if (control !== 'lights' && !this.manualGears) {
        this.hover = this.armed = undefined;
        this.pinchReady = false;
        this.pinchWasDown = right.pinch;
        return;
      }
      if (control !== this.hover) {
        this.hover = control;
        this.hoverSince = now;
        this.armed = undefined;
        this.pinchReady = false;
      }
      if (!this.armed && now - this.hoverSince >= this.options.dwellMs) {
        this.armed = control;
        this.pinchReady = !right.pinch;
      }
      if (this.armed && !right.pinch) this.pinchReady = true;
      if (this.armed && this.pinchReady && right.pinch && !this.pinchWasDown) {
        this.action = this.armed;
        this.pinchReady = false;
      }
      this.pinchWasDown = right.pinch;
      return;
    }
    if (this.dashboard) this.clearDashboard();
    if (right.fist) {
      this.handbrake = true;
      this.pedalLocked = true;
      this.throttle = this.brake = 0;
      return;
    }
    if (this.handbrake) this.pedalLocked = true;
    this.handbrake = false;
    if (right.pinch || !right.open) {
      this.throttle = this.brake = 0;
      this.pedalLocked = true;
      return;
    }
    const displacement = c.right.y - right.palm.y;
    const travel = displacement >= 0 ? c.right.y - c.rightMin : c.rightMax - c.right.y;
    const value = remapDeadzone(displacement / travel * this.options.sensitivity, this.options.deadzone);
    if (this.pedalLocked) {
      this.throttle = this.brake = 0;
      if (value === 0) this.pedalLocked = false;
      return;
    }
    const factor = 1 - Math.exp(-dt / this.options.smoothingMs);
    if (value > 0) {
      this.brake = 0;
      this.throttle += (value - this.throttle) * factor;
    } else if (value < 0) {
      this.throttle = 0;
      this.brake += (-value - this.brake) * factor;
    } else {
      this.throttle = this.brake = 0;
    }
  }

  private clearDashboard(): void {
    this.dashboard = false;
    this.hover = this.armed = undefined;
    this.pinchWasDown = this.pinchReady = false;
    this.action = undefined;
  }

  private output(): ControlState {
    return {
      steer: this.steer, throttle: this.throttle, brake: this.brake,
      handbrake: this.handbrake, steerSource: 'hand', handSteer: this.steer,
    };
  }
}
