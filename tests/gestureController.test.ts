import { describe, expect, it } from 'vitest';
import { GestureController, type HandFrame } from '../src/input/GestureController';

function frame(leftX = 0.3, rightY = 0.5, rightX = 0.5, fist = false, pinch = false): HandFrame {
  return {
    left: { palm: { x: leftX, y: 0.5 }, fist: false, pinch: false, open: true },
    right: { palm: { x: rightX, y: rightY }, fist, pinch, open: !fist && !pinch },
  };
}

function calibrated(): GestureController {
  const controller = new GestureController({ smoothingMs: 40 });
  controller.ingest(frame(), 0);
  expect(controller.calibrate()).toBe(true);
  controller.ingest(frame(0.1, 0.3), 40);
  controller.ingest(frame(0.5, 0.7), 80);
  controller.ingest(frame(), 120);
  expect(controller.calibrate()).toBe(true);
  controller.update(120);
  return controller;
}

describe('two-hand driving', () => {
  it('calibrates independently and steers while braking or accelerating', () => {
    const c = calibrated();
    c.ingest(frame(0.1, 0.7), 160);
    const braking = c.update(160);
    expect(braking.steer).toBeLessThan(-0.5);
    expect(braking.brake).toBeGreaterThan(0.5);
    expect(braking.throttle).toBe(0);
    c.ingest(frame(0.5, 0.3), 240);
    const accelerating = c.update(240);
    expect(accelerating.steer).toBeGreaterThan(0.5);
    expect(accelerating.throttle).toBeGreaterThan(0.5);
    expect(accelerating.brake).toBe(0);
  });

  it('requires neutral after handbrake and tracking loss', () => {
    const c = calibrated();
    c.ingest(frame(0.3, 0.3, 0.5, true), 160);
    expect(c.update(160)).toMatchObject({ handbrake: true, throttle: 0, brake: 0 });
    c.ingest(frame(0.3, 0.3), 200);
    expect(c.update(200)).toMatchObject({ handbrake: false, throttle: 0, brake: 0 });
    c.ingest(frame(), 240);
    c.update(240);
    c.ingest(frame(0.3, 0.3), 280);
    expect(c.update(280).throttle).toBeGreaterThan(0);
    c.ingest({}, 320);
    c.update(520);
    expect(c.update(560)).toMatchObject({ throttle: 0, brake: 0, handbrake: false });
    c.ingest(frame(0.3, 0.3), 600);
    expect(c.update(600).throttle).toBe(0);
  });

  it('only arms dashboard controls after dwell and fires once per fresh pinch', () => {
    const c = calibrated();
    c.setManualGears(true);
    c.ingest(frame(0.3, 0.2, 0.7, false, true), 160);
    expect(c.update(160)).toMatchObject({ throttle: 0, brake: 0, handbrake: false });
    for (const now of [260, 360, 460, 560, 650]) {
      c.ingest(frame(0.3, 0.2, 0.7, false, true), now);
      c.update(now);
    }
    expect(c.armedAction).toBe('lights');
    expect(c.consumeAction()).toBeUndefined();
    c.ingest(frame(0.3, 0.2, 0.7), 690);
    c.update(690);
    c.ingest(frame(0.3, 0.2, 0.7, false, true), 730);
    c.update(730);
    expect(c.consumeAction()).toBe('lights');
    c.ingest(frame(0.3, 0.2, 0.7, false, true), 770);
    c.update(770);
    expect(c.consumeAction()).toBeUndefined();
    c.ingest(frame(0.3, 0.3), 810);
    expect(c.update(810)).toMatchObject({ throttle: 0, brake: 0, handbrake: false });
    c.ingest(frame(), 850);
    c.update(850);
    c.ingest(frame(0.3, 0.3), 890);
    expect(c.update(890).throttle).toBeGreaterThan(0);
  });

  it('suppresses handbrake and pedals in the dashboard and clears arm on flicker', () => {
    const c = calibrated();
    c.ingest(frame(0.3, 0.2, 0.7, true), 160);
    expect(c.update(160)).toMatchObject({ throttle: 0, brake: 0, handbrake: false });
    for (const now of [260, 360, 460, 560, 650]) {
      c.ingest(frame(0.3, 0.2, 0.7), now);
      c.update(now);
    }
    expect(c.armedAction).toBe('lights');
    c.ingest({ left: frame().left }, 690);
    c.update(690);
    expect(c.armedAction).toBeUndefined();
    c.ingest(frame(0.3, 0.2, 0.7, false, true), 730);
    c.update(730);
    expect(c.consumeAction()).toBeUndefined();
  });

  it('eases lost steering and neutralizes stale inputs even without new frames', () => {
    const c = calibrated();
    c.ingest(frame(0.5, 0.3), 160);
    const moving = c.update(160);
    c.ingest({}, 200);
    expect(c.update(200).throttle).toBe(moving.throttle);
    const lost = c.update(400);
    expect(lost.throttle).toBe(0);
    expect(lost.steer).toBeGreaterThan(0);
    expect(lost.steer).toBeLessThan(moving.steer);
    c.update(2200);
    expect(c.bothLost).toBe(true);
  });

  it('does not arm manual gears in automatic mode', () => {
    const c = calibrated();
    c.ingest(frame(0.3, 0.5, 0.7), 160);
    c.update(160);
    c.ingest(frame(0.3, 0.5, 0.7), 700);
    c.update(700);
    expect(c.armedAction).toBeUndefined();
  });

  it('arms manual gear controls and requires a new pinch in each region', () => {
    const c = calibrated();
    c.setManualGears(true);
    for (const now of [160, 260, 360, 460, 560, 660]) {
      c.ingest(frame(0.3, 0.5, 0.7), now);
      c.update(now);
    }
    expect(c.armedAction).toBe('gearDown');
    c.ingest(frame(0.3, 0.5, 0.7, false, true), 700);
    c.update(700);
    expect(c.consumeAction()).toBe('gearDown');
    for (const now of [740, 840, 940, 1040, 1140, 1240]) {
      c.ingest(frame(0.3, 0.8, 0.7, false, true), now);
      c.update(now);
    }
    expect(c.armedAction).toBe('gearUp');
    expect(c.consumeAction()).toBeUndefined();
  });
});
