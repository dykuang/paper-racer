import { describe, expect, it } from 'vitest';
import { approach } from '../src/input/KeyboardSource';

describe('keyboard input smoothing', () => {
  it('reaches at least 95 percent throttle in about a quarter second at different frame rates', () => {
    for (const dt of [1 / 30, 1 / 60, 1 / 144]) {
      let value = 0;
      const steps = Math.round(0.25 / dt);
      for (let i = 0; i < steps; i += 1) value = approach(value, 1, 12, dt);
      expect(value).toBeGreaterThanOrEqual(0.95);
      expect(value).toBeLessThanOrEqual(1);
    }
  });

  it('smoothly returns the steering input toward center', () => {
    const returned = approach(1, 0, 18, 0.1);
    expect(returned).toBeGreaterThan(0);
    expect(returned).toBeLessThan(1);
  });
});
