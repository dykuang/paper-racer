import type { ControlState } from '../vehicle/Vehicle';

const K_THROTTLE_UP = 12;
const K_THROTTLE_DOWN = 10;
const K_BRAKE_UP = 20;
const K_BRAKE_DOWN = 14;
const K_STEER_IN = 14;
const K_STEER_RETURN = 18;
const PREVENT_DEFAULT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ']);

export class KeyboardSource {
  private readonly keys = new Set<string>();
  private readonly pressed = new Set<string>();
  private throttle = 0;
  private brake = 0;
  private steer = 0;
  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (isTypingTarget(event)) return;
    if (PREVENT_DEFAULT.has(event.key)) event.preventDefault();
    if (event.repeat) return;
    const key = normalizeKey(event.key);
    this.keys.add(key);
    this.pressed.add(key);
  };
  private readonly onKeyUp = (event: KeyboardEvent): void => {
    if (isTypingTarget(event)) return;
    if (PREVENT_DEFAULT.has(event.key)) event.preventDefault();
    this.keys.delete(normalizeKey(event.key));
  };
  private readonly clear = (): void => {
    this.keys.clear();
    this.pressed.clear();
    this.throttle = 0;
    this.brake = 0;
    this.steer = 0;
  };
  private readonly onVisibilityChange = (): void => {
    if (document.visibilityState !== 'visible') this.clear();
  };

  constructor() {
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp, { passive: false });
    window.addEventListener('blur', this.clear);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  update(dt: number): ControlState {
    const throttleTarget = this.isDown('w', 'ArrowUp') ? 1 : 0;
    const brakeTarget = this.isDown('s', 'ArrowDown') ? 1 : 0;
    const steerTarget = Number(this.isDown('d', 'ArrowRight')) - Number(this.isDown('a', 'ArrowLeft'));
    this.throttle = approach(this.throttle, throttleTarget, throttleTarget ? K_THROTTLE_UP : K_THROTTLE_DOWN, dt);
    this.brake = approach(this.brake, brakeTarget, brakeTarget ? K_BRAKE_UP : K_BRAKE_DOWN, dt);
    this.steer = approach(
      this.steer,
      steerTarget,
      steerTarget === 0 ? K_STEER_RETURN : K_STEER_IN,
      dt,
    );

    return {
      steer: this.steer,
      throttle: this.throttle,
      brake: this.brake,
      handbrake: this.isDown(' ', 'Space'),
      steerSource: this.steeringActive ? 'keyboard' : 'none',
    };
  }

  get steeringActive(): boolean {
    return this.isDown('d', 'ArrowRight', 'a', 'ArrowLeft');
  }

  get drivingActive(): boolean {
    return this.isDown('w', 'ArrowUp', 's', 'ArrowDown', 'a', 'ArrowLeft', 'd', 'ArrowRight', ' ', 'Space');
  }

  consumePressed(key: string): boolean {
    const normalized = normalizeKey(key);
    const wasPressed = this.pressed.has(normalized);
    this.pressed.delete(normalized);
    return wasPressed;
  }

  clearPressed(): void {
    this.pressed.clear();
  }

  /** Recenter filtered pedals after a reset without forgetting physically held keys. */
  resetSmoothing():void {this.throttle=0;this.brake=0;this.steer=0;}

  clearAll(): void {
    this.clear();
    this.pressed.clear();
    this.throttle = 0;
    this.brake = 0;
    this.steer = 0;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.clear);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  private isDown(...keys: string[]): boolean {
    return keys.some((key) => this.keys.has(normalizeKey(key)));
  }
}

export function approach(value: number, target: number, k: number, dt: number): number {
  return value + (target - value) * (1 - Math.exp(-k * dt));
}

function normalizeKey(key: string): string {
  return key.length === 1 ? key.toLowerCase() : key;
}

function isTypingTarget(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null;
  if (!target || !target.tagName) return false;
  return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' || target.isContentEditable;
}
