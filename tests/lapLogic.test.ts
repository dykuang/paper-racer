import { describe, expect, it, vi } from 'vitest';
import { formatTime, RaceSession } from '../src/game/RaceSession';
import { bestLapKey } from '../src/game/Settings';

describe('race lap progression', () => {
  it('does not award checkpoints when reversing across the start line', () => {
    const session = new RaceSession(3, 'test', 'track');
    session.update(0, 0);
    session.update(0.999, 1);
    expect(session.snapshot().nextCheckpoint).toBe(1);
    session.update(0.001, 1);
    expect(session.snapshot().lap).toBe(1);
    expect(session.snapshot().nextCheckpoint).toBe(1);
  });

  it('requires all checkpoints in order before counting a lap', () => {
    const session = new RaceSession(3, 'test', 'track');
    session.update(0, 0);
    for (let checkpoint = 1; checkpoint < 8; checkpoint += 1) session.update(checkpoint / 8, 1);
    expect(session.snapshot().lap).toBe(1);
    expect(session.snapshot().nextCheckpoint).toBe(8);
    session.update(0.01, 1);
    expect(session.snapshot().lap).toBe(2);
    expect(session.snapshot().splitTimes).toHaveLength(1);
  });

  it('does not count a lap before the final checkpoint is reached', () => {
    const session = new RaceSession(3, 'test', 'track');
    session.update(0, 0);
    for (const alongT of [0.13, 0.26, 0.39, 0.51, 0.64, 0.76]) {
      session.update(alongT, 0.1);
    }
    session.update(0.02, 0.1);
    expect(session.snapshot().lap).toBe(1);
    expect(session.snapshot().nextCheckpoint).toBe(7);
  });

  it('reports elapsed split and best-lap times', () => {
    const session = new RaceSession(3, 'test', 'track');
    session.update(0, 0);
    for (let i = 1; i <= 8; i += 1) session.update(i / 8, 0.25);
    session.update(0.01, 0.25);
    expect(session.snapshot().splitTimes[0]).toBeCloseTo(2.25);
    expect(session.snapshot().bestLap).toBeCloseTo(2.25);
  });

  it('finishes a point-to-point race only after ordered checkpoints and the finish',()=>{
    const session=new RaceSession(1,'test','open',false);
    session.update(1,1);
    expect(session.finished).toBe(false);
    session.update(0,0);
    for(let k=1;k<8;k++)session.update(k/8,1);
    session.update(1,1,false);
    expect(session.finished).toBe(false);
    session.update(1,1,true);
    expect(session.finished).toBe(true);
    expect(session.snapshot().splitTimes).toHaveLength(1);
  });

  it('adds only time outside the one-second grace and resets grace on reentry',()=>{
    const session=new RaceSession(1);
    session.update(0,0.6,false);
    session.update(0,0.4,false);
    expect(session.snapshot().penaltyTime).toBeCloseTo(0);
    session.update(0,0.5,false);
    expect(session.snapshot().penaltyTime).toBeCloseTo(0.5);
    expect(session.snapshot().totalTime).toBeCloseTo(2);
    session.update(0,0.1,true);
    session.update(0,0.9,false);
    expect(session.snapshot().penaltyTime).toBeCloseTo(0.5);
    session.reset();
    expect(session.snapshot().penaltyTime).toBe(0);
  });
  it('charges exactly five seconds per manual recovery, preserving checkpoints and previous off-road penalties',()=>{
    const session=new RaceSession(2);
    session.update(.125,2);
    session.update(.6,2,false);
    const before=session.snapshot();
    expect(session.recoveryAlongT).toBe(.125);
    expect(session.penalizeVehicleReset()).toBe(true);
    const after=session.snapshot();
    expect(after.penaltyTime).toBeCloseTo(before.penaltyTime+5);
    expect(after.totalTime).toBeCloseTo(before.totalTime+5);
    expect(after.lapTime).toBeCloseTo(before.lapTime+5);
    expect(after.offRouteTime).toBe(0);
    expect(after.nextCheckpoint).toBe(before.nextCheckpoint);
    expect(after.lap).toBe(before.lap);
    expect(session.recoveryAlongT).toBe(.125);
    session.penalizeVehicleReset();expect(session.snapshot().penaltyTime).toBeCloseTo(before.penaltyTime+10);
    session.reset();expect(session.snapshot().penaltyTime).toBe(0);
  });
  it('can rewind a blocked recovery without granting gates or changing laps',()=>{
    const s=new RaceSession(2);s.update(.125,1);s.update(.17,1);
    const checkpoint=s.snapshot().nextCheckpoint;s.penalizeVehicleReset(.15);
    expect(s.recoveryAlongT).toBe(.15);expect(s.snapshot().nextCheckpoint).toBe(checkpoint);
    s.penalizeVehicleReset(.5);expect(s.recoveryAlongT).toBe(.15);
    expect(s.snapshot().penaltyTime).toBe(10);
  });
  it('includes recovery in split and best time and rejects recovery after finish',()=>{
    const session=new RaceSession(1,'test','open-reset',false);
    session.update(0,0);session.penalizeVehicleReset();
    for(let k=1;k<=8;k++)session.update(k/8,1);
    expect(session.finished).toBe(true);
    const after=session.snapshot();expect(after.totalTime).toBe(13);expect(after.bestLap).toBe(13);expect(after.splitTimes).toEqual([13]);
    expect(session.penalizeVehicleReset()).toBe(false);expect(session.snapshot()).toEqual(after);
  });
  it('formats lap times with rounded milliseconds and carry', () => {
    expect(formatTime(31.2)).toBe('00:31.200');
    expect(formatTime(95.432)).toBe('01:35.432');
    expect(formatTime(59.9996)).toBe('01:00.000');
    expect(formatTime(Number.POSITIVE_INFINITY)).toBe('--:--.---');
  });

  it('finishes after the configured number of laps and keeps every split', () => {
    const session = new RaceSession(3, 'test', 'track');
    session.update(0, 0);
    for (let lap = 0; lap < 3; lap += 1) {
      for (let checkpoint = 1; checkpoint <= 8; checkpoint += 1) session.update(checkpoint / 8, 0.1);
      session.update(0.01, 0.1);
    }
    const snapshot = session.snapshot();
    expect(snapshot.finished).toBe(true);
    expect(snapshot.splitTimes).toHaveLength(3);
    expect(snapshot.totalTime).toBeCloseTo(2.7);
  });

  it('records new-layout laps without overwriting old-layout times', () => {
    const records = new Map([['paper-racer:best:driver:paper-loop', '30']]);
    vi.stubGlobal('window', { localStorage: {
      getItem: (key: string) => records.get(key) ?? null,
      setItem: (key: string, value: string) => records.set(key, value),
    } });
    try {
      const session = new RaceSession(1, 'driver', 'paper-loop');
      expect(session.previousBest).toBe(Number.POSITIVE_INFINITY);
      session.update(0, 0);
      for (let checkpoint = 1; checkpoint <= 8; checkpoint += 1) session.update(checkpoint / 8, 1);
      session.update(0.01, 1);
      expect(records.get(bestLapKey('driver', 'paper-loop'))).toBe('9');
      expect(records.get('paper-racer:best:driver:paper-loop')).toBe('30');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
