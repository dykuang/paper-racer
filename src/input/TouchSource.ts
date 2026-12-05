import { clamp } from './steeringMath';
import type { ControlState } from '../vehicle/Vehicle';

export class TouchSource {
  private steer = 0;
  private throttle = 0;
  private brake = 0;
  private handbrake = false;
  private steering = false;
  private readonly pedalCleanup: (()=>void)[] = [];
  private readonly onWheelDown = (event: PointerEvent): void => {
    this.steering = true;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.updateSteer(event);
  };
  private readonly onWheelMove = (event: PointerEvent): void => {
    if (this.steering) this.updateSteer(event);
  };
  private readonly onWheelUp = (): void => {
    this.steering = false;
    this.steer = 0;
  };

  constructor(
    private readonly wheel: HTMLElement,
    private readonly throttleButton: HTMLElement,
    private readonly brakeButton: HTMLElement,
    private readonly driftButton?: HTMLElement,
  ) {
    wheel.addEventListener('pointerdown', this.onWheelDown);
    wheel.addEventListener('pointermove', this.onWheelMove);
    wheel.addEventListener('pointerup', this.onWheelUp);
    wheel.addEventListener('pointercancel', this.onWheelUp);
    this.bindPedal(throttleButton, (value) => { this.throttle = value; });
    this.bindPedal(brakeButton, (value) => { this.brake = value; });
    if (driftButton) this.bindPedal(driftButton, value => { this.handbrake = value > 0; });
  }

  get steeringActive(): boolean {
    return Math.abs(this.steer) > 0.01;
  }

  update(): ControlState {
    return {
      steer: this.steer,
      throttle: this.throttle,
      brake: this.brake,
      handbrake: this.handbrake,
      steerSource: this.steeringActive ? 'touch' : 'none',
    };
  }

  reset(): void {
    this.steering = false;
    this.steer = 0;
    this.throttle = 0;
    this.brake = 0;
    this.handbrake = false;
  }

  dispose(): void {
    this.reset();
    this.wheel.removeEventListener('pointerdown', this.onWheelDown);
    this.wheel.removeEventListener('pointermove', this.onWheelMove);
    this.wheel.removeEventListener('pointerup', this.onWheelUp);
    this.wheel.removeEventListener('pointercancel', this.onWheelUp);
    for(const cleanup of this.pedalCleanup) cleanup();
    this.pedalCleanup.length=0;
  }

  private updateSteer(event: PointerEvent): void {
    const rect = this.wheel.getBoundingClientRect();
    this.steer = clamp(((event.clientX - rect.left) / rect.width - 0.5) * 2.2, -1, 1);
  }

  private bindPedal(element: HTMLElement, setter: (value: number) => void): void {
    const set = (event: PointerEvent): void => {
      event.preventDefault();
      setter(1);
      element.setPointerCapture(event.pointerId);
    };
    const clear = (): void => setter(0);
    element.addEventListener('pointerdown', set);
    element.addEventListener('pointerup', clear);
    element.addEventListener('pointercancel', clear);
    element.addEventListener('lostpointercapture', clear);
    element.addEventListener('pointerleave', clear);
    this.pedalCleanup.push(()=>{
      element.removeEventListener('pointerdown',set);
      for(const name of ['pointerup','pointercancel','lostpointercapture','pointerleave']) element.removeEventListener(name,clear);
    });
  }
}
