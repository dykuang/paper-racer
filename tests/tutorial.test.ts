import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  createTutorialContext,
  evaluateStation,
  TutorialDirector,
  type TutorialTelemetry,
} from '../src/game/TutorialDirector';
import { TUTORIAL_STATIONS } from '../src/world/TutorialData';
import { TUTORIAL_TRACK } from '../src/world/TrackData';
import { buildTrack } from '../src/world/TrackBuilder';
import { PAPER_DART } from '../src/vehicle/carData';
import { createVehicleState, stepVehicle } from '../src/vehicle/Vehicle';
import { RaceSession } from '../src/game/RaceSession';

const telemetry = (patch: Partial<TutorialTelemetry> = {}): TutorialTelemetry => ({
  speed: 0,
  alongS: 0,
  lateralOffset: 0,
  throttle: 0,
  brake: 0,
  handbrake: false,
  ...patch,
});

describe('tutorial station 1 · start gate', () => {
  it('passes at 11 m/s and fails below the threshold', () => {
    const station = TUTORIAL_STATIONS[0]!;
    const context = createTutorialContext(telemetry({ alongS: 25, speed: 10 }));
    context.previousAlongS = 25;
    expect(evaluateStation(station, telemetry({ alongS: 31, speed: 11 }), 1 / 60, context)).toBe('passed');

    const slow = createTutorialContext(telemetry({ alongS: 25, speed: 9 }));
    slow.previousAlongS = 25;
    expect(evaluateStation(station, telemetry({ alongS: 31, speed: 9 }), 1 / 60, slow)).toBe('failed');
  });
});

describe('tutorial station 2 · coast down', () => {
  it('needs a 3 m/s drop without brake or handbrake', () => {
    const station = TUTORIAL_STATIONS[1]!;
    const context = createTutorialContext(telemetry({ speed: 12 }));
    expect(evaluateStation(station, telemetry({ speed: 12, throttle: 1 }), 0.1, context)).toBe('active');
    expect(evaluateStation(station, telemetry({ speed: 12, throttle: 0 }), 0.1, context)).toBe('active');
    expect(evaluateStation(station, telemetry({ speed: 8, throttle: 0 }), 0.5, context)).toBe('passed');

    const braking = createTutorialContext(telemetry({ speed: 12 }));
    braking.coastStarted = true;
    braking.initialSpeed = 12;
    expect(evaluateStation(station, telemetry({ speed: 8, brake: 1 }), 0.5, braking)).toBe('failed');
  });
});

describe('tutorial station 3 · stop in the parking area', () => {
  it('passes only after staying stopped inside the marked area', () => {
    const station = TUTORIAL_STATIONS[2]!;
    const context = createTutorialContext(telemetry({ alongS: 105 }));
    for (let i = 0; i < 29; i += 1) {
      expect(evaluateStation(station, telemetry({ alongS: 105 }), 1 / 60, context)).toBe('active');
    }
    expect(evaluateStation(station, telemetry({ alongS: 105 }), 1 / 60, context)).toBe('passed');

    const outside = createTutorialContext(telemetry({ alongS: 105, lateralOffset: 6 }));
    expect(evaluateStation(station, telemetry({ alongS: 105, lateralOffset: 6 }), 1, outside)).toBe('idle');

    const overshoot = createTutorialContext(telemetry({ alongS: 105 }));
    expect(evaluateStation(station, telemetry({ alongS: 130 }), 1 / 60, overshoot)).toBe('failed');
  });
});

describe('tutorial station 4 · reverse gate', () => {
  it('requires crossing backward at -2 m/s or faster', () => {
    const station = TUTORIAL_STATIONS[3]!;
    const context = createTutorialContext(telemetry({ alongS: 112 }));
    context.previousAlongS = 111;
    expect(evaluateStation(station, telemetry({ alongS: 95, speed: -2.5 }), 1 / 60, context)).toBe('passed');

    const forward = createTutorialContext(telemetry({ alongS: 112 }));
    forward.previousAlongS = 111;
    expect(evaluateStation(station, telemetry({ alongS: 95, speed: 2 }), 1 / 60, forward)).toBe('failed');
  });
});

describe('tutorial station 5 · slalom gates', () => {
  it('passes the three gates in order and fails when missing one', () => {
    const station = TUTORIAL_STATIONS[4]!;
    const context = createTutorialContext(telemetry({ alongS: 138 }));
    context.previousAlongS = 149.9;
    expect(evaluateStation(station, telemetry({ alongS: 150.1, lateralOffset: -4 }), 1 / 60, context)).toBe('active');
    context.previousAlongS = 174.9;
    expect(evaluateStation(station, telemetry({ alongS: 175.1, lateralOffset: 4 }), 1 / 60, context)).toBe('active');
    context.previousAlongS = 199.9;
    expect(evaluateStation(station, telemetry({ alongS: 200.1, lateralOffset: -4 }), 1 / 60, context)).toBe('passed');
    expect(context.gateCrossed).toBe(3);

    const missed = createTutorialContext(telemetry({ alongS: 138 }));
    missed.previousAlongS = 149.9;
    expect(evaluateStation(station, telemetry({ alongS: 150.1, lateralOffset: 0 }), 1 / 60, missed)).toBe('failed');

    const hit = createTutorialContext(telemetry({ alongS: 138 }));
    hit.previousAlongS = 149.9;
    expect(evaluateStation(station, telemetry({ alongS: 150.1, lateralOffset: -4, collidedThisFrame: true }), 1 / 60, hit)).toBe('failed');
  });
});

describe('tutorial station 6 · handbrake U-turn', () => {
  it('needs 150 degrees of yaw while the handbrake is used', () => {
    const station = TUTORIAL_STATIONS[5]!;
    const context = createTutorialContext(telemetry({ alongS: 236, yaw: 0 }));
    let result = 'active';
    for (let i = 1; i <= 30 && result !== 'passed'; i += 1) {
      result = evaluateStation(station, telemetry({ alongS: 236, yaw: i * 0.1, handbrake: true }), 1 / 60, context);
    }
    expect(result).toBe('passed');

    const noHandbrake = createTutorialContext(telemetry({ alongS: 236, yaw: 0 }));
    let disabled = 'active';
    for (let i = 1; i <= 30 && disabled !== 'passed'; i += 1) {
      disabled = evaluateStation(station, telemetry({ alongS: 236, yaw: i * 0.1 }), 1 / 60, noHandbrake);
    }
    expect(disabled).toBe('active');
  });
});

describe('tutorial station 7 · camera sequence', () => {
  it('requires third → first → third', () => {
    const station = TUTORIAL_STATIONS[6]!;
    const context = createTutorialContext(telemetry({ alongS: 320 }));
    expect(evaluateStation(station, telemetry({ cameraMode: 'third' }), 1 / 60, context)).toBe('active');
    expect(evaluateStation(station, telemetry({ cameraMode: 'first' }), 1 / 60, context)).toBe('active');
    expect(evaluateStation(station, telemetry({ cameraMode: 'third' }), 1 / 60, context)).toBe('passed');
  });
});

describe('tutorial station 8 · optional camera steering', () => {
  it('skips without hand input and passes after three seconds of steering', () => {
    const station = TUTORIAL_STATIONS[7]!;
    const keyboard = createTutorialContext(telemetry({ alongS: 390 }));
    expect(evaluateStation(station, telemetry({ inputMode: 'keyboard' }), 1 / 60, keyboard)).toBe('skipped');

    const hand = createTutorialContext(telemetry({ alongS: 390 }));
    let result = 'active';
    for (let i = 0; i < 200 && result !== 'passed'; i += 1) {
      result = evaluateStation(station, telemetry({ inputMode: 'hand', steer: 0.5 }), 1 / 60, hand);
    }
    expect(result).toBe('passed');
  });
});

describe('tutorial director', () => {
  it('advances strictly in order and ignores later station conditions', () => {
    const director = new TutorialDirector(telemetry({ alongS: 46, speed: 0 }), 2);
    for (let i = 0; i < 200; i += 1) director.update(telemetry({ alongS: 105, speed: 0 }), 1 / 60);
    expect(director.stepNumber).toBe(2);
  });

  it('resets a station after failure and allows a retry', () => {
    const director = new TutorialDirector(telemetry({ alongS: 138 }), 5);
    director.update(telemetry({ alongS: 149.9, speed: 10, lateralOffset: -4 }), 1 / 60);
    expect(director.update(telemetry({ alongS: 150.1, speed: 10, lateralOffset: 0 }), 1 / 60)).toBe('failed');
    expect(director.current?.id).toBe(5);
    director.resetStation(telemetry({ alongS: 138 }));
    director.update(telemetry({ alongS: 149.9, speed: 10, lateralOffset: -4 }), 1 / 60);
    director.update(telemetry({ alongS: 150.1, speed: 10, lateralOffset: -4 }), 1 / 60);
    director.update(telemetry({ alongS: 175.1, speed: 10, lateralOffset: 4 }), 1 / 60);
    expect(director.update(telemetry({ alongS: 200.1, speed: 10, lateralOffset: -4 }), 1 / 60)).toBe('passed');
    expect(director.stepNumber).toBe(6);
  });

  it('skips station 8 without hand input and still completes', () => {
    const director = new TutorialDirector(telemetry({ alongS: 390 }), 8);
    expect(director.update(telemetry({ alongS: 391, inputMode: 'keyboard' }), 1 / 60)).toBe('skipped');
    expect(director.complete).toBe(true);
  });

  it('re-arms the activation gate after a reset instead of instantly evaluating', () => {
    const director = new TutorialDirector(telemetry({ alongS: 253 }), 8);
    director.resetStation(telemetry({ alongS: 253 }));
    expect(director.update(telemetry({ alongS: 253, inputMode: 'keyboard' }), 1 / 60)).toBe('idle');
    expect(director.complete).toBe(false);
    expect(director.stepNumber).toBe(8);
  });

  it('treats a respawn teleport as a station reset, not a gate crossing', () => {
    const director = new TutorialDirector(telemetry({ alongS: 138 }), 5);
    expect(director.update(telemetry({ alongS: 200, speed: 10, lateralOffset: -4 }), 1 / 60)).toBe('active');
    expect(director.current?.id).toBe(5);
  });

  it('advances through the parking stop into the reverse gate', () => {
    const park = new TutorialDirector(telemetry({ alongS: 105 }), 3);
    let result = 'idle';
    for (let i = 0; i < 40 && park.stepNumber === 3 && result !== 'passed'; i += 1) {
      result = park.update(telemetry({ alongS: 105 }), 1 / 60);
    }
    expect(result).toBe('passed');
    expect(park.stepNumber).toBe(4);

    const reverse = new TutorialDirector(telemetry({ alongS: 112 }), 4);
    reverse.update(telemetry({ alongS: 111, speed: -1 }), 1 / 60);
    expect(reverse.update(telemetry({ alongS: 95, speed: -2.5 }), 1 / 60)).toBe('passed');
    expect(reverse.stepNumber).toBe(5);
  });
});

describe('tutorial track is not a race track', () => {
  it('never counts laps on the open tutorial course', () => {
    const session = new RaceSession(3, 'test', 'tutorial');
    for (let i = 0; i <= 100; i += 1) session.update(i / 100, 0.1);
    expect(session.snapshot().lap).toBe(1);
    expect(session.snapshot().splitTimes).toHaveLength(0);
    expect(session.snapshot().finished).toBe(false);
  });
});

describe('tutorial track regression drive', () => {
  it('drives the first three stations through the vehicle and track simulation', () => {
    const track = buildTrack(TUTORIAL_TRACK);
    let vehicle = createVehicleState();
    let lastIndex = 0;
    const director = new TutorialDirector(telemetry());
    const dt = 1 / 120;
    let completed = false;

    for (let frame = 0; frame < 60_000 && director.stepNumber < 4; frame += 1) {
      const projection = track.project(new THREE.Vector3(vehicle.x, 0, vehicle.z), lastIndex);
      lastIndex = projection.index;
      const station = director.current?.id;
      let input = { steer: 0, throttle: 0, brake: 0, handbrake: false };
      if (station === 1) {
        input = { ...input, throttle: 1 };
      } else if (station === 3 && projection.alongS < 105 && vehicle.speed < 5.5) {
        input = { ...input, throttle: 0.65 };
      } else if (station === 3 && projection.alongS >= 105 && vehicle.speed > 0.3) {
        input = { ...input, brake: 1 };
      }

      vehicle = stepVehicle(vehicle, input, PAPER_DART, dt);
      const nextProjection = track.project(
        new THREE.Vector3(vehicle.x, 0, vehicle.z),
        lastIndex,
      );
      lastIndex = nextProjection.index;
      const result = director.update(telemetry({
        speed: vehicle.speed,
        alongS: nextProjection.alongS,
        lateralOffset: nextProjection.lateralOffset,
        throttle: input.throttle,
        brake: input.brake,
        handbrake: input.handbrake,
      }), dt);
      if (result === 'passed' && director.stepNumber >= 4) completed = true;
    }

    expect(completed).toBe(true);
    expect(director.stepNumber).toBe(4);
  });
});
