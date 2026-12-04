import { describe, expect, it } from 'vitest';
import {
  classifyHandGesture,
  mapHandPosition,
  mapWheelAngle,
  remapDeadzone,
  releaseToCenter,
  wrapToPi,
} from '../src/input/steeringMath';

describe('steering math', () => {
  it('maps a horizontal wheel to center and clockwise rotation to right', () => {
    expect(mapWheelAngle(0, 0)).toBe(0);
    expect(mapWheelAngle(Math.PI / 4, 0)).toBeGreaterThan(0);
    expect(mapWheelAngle(-Math.PI / 4, 0)).toBeLessThan(0);
  });

  it('wraps angles and applies a deadzone', () => {
    expect(wrapToPi(Math.PI * 3)).toBeCloseTo(Math.PI);
    expect(remapDeadzone(0.04, 0.08)).toBe(0);
    expect(remapDeadzone(1, 0.08)).toBe(1);
  });

  it('returns smoothly to center after hands are lost', () => {
    expect(releaseToCenter(1, 0.12)).toBeCloseTo(Math.E ** -1);
    expect(releaseToCenter(-0.5, 1)).toBeGreaterThan(-0.001);
  });

  it('maps mirrored horizontal hand movement to steering independent of height', () => {
    const neutral = { x: 0.5, y: 0.5 };
    expect(mapHandPosition(neutral, neutral)).toBe(0);
    expect(mapHandPosition({ x: 0.2, y: 0.82 }, neutral)).toBeGreaterThan(0);
    expect(mapHandPosition({ x: 0.8, y: 0.18 }, neutral)).toBeLessThan(0);
  });

  it('distinguishes open palm, thumbs-up and fist, defaulting uncertain shapes to neutral', () => {
    const hand = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 }));
    hand[9] = { x: 0.5, y: 0.4 };
    for (const index of [8, 12, 16, 20]) hand[index] = { x: 0.5, y: 0.2 };
    expect(classifyHandGesture(hand)).toBe('neutral');

    for (const index of [8, 12, 16, 20]) hand[index] = { x: 0.5, y: 0.53 };
    expect(classifyHandGesture(hand)).toBe('brake');

    hand[4] = { x: 0.65, y: 0.28 };
    expect(classifyHandGesture(hand)).toBe('throttle');
    expect(classifyHandGesture(hand.slice(0, 10))).toBe('neutral');
  });
});
