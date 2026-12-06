import { describe, expect, it } from 'vitest';
import { CARS, PAPER_DART } from '../src/vehicle/carData';
import { createVehicleState, MAX_REVERSE, REVERSE_GEAR, automaticGear, selectDirection, driftAngle, stepVehicle } from '../src/vehicle/Vehicle';

const controls = {
  steer: 0,
  throttle: 0,
  brake: 0,
  handbrake: false,
};

function run(state: ReturnType<typeof createVehicleState>, input: typeof controls, seconds: number) {
  const steps = Math.round(seconds * 120);
  for (let i = 0; i < steps; i += 1) state = stepVehicle(state, input, PAPER_DART, 1 / 120);
  return state;
}

describe('arcade vehicle physics', () => {
  it('moderates acceleration for all cars while allowing the tutorial start gate', () => {
    for (const spec of CARS) {
      let state = createVehicleState();
      for (let i = 0; i < 120; i += 1) state = stepVehicle(state, { ...controls, throttle: 1 }, spec, 1 / 120);
      expect(state.speed).toBeGreaterThan(4.5);
      expect(state.speed).toBeLessThan(9);
      while (-state.z < 30) state = stepVehicle(state, { ...controls, throttle: 1 }, spec, 1 / 120);
      expect(state.speed).toBeGreaterThanOrEqual(11);
    }
  });

  it('reduces sustained yaw response as speed rises', () => {
    for (const spec of CARS) {
      const measure = (speed: number) => {
        let state = { ...createVehicleState(), speed, steering: 1 };
        for (let i = 0; i < 240; i += 1) {
          state = stepVehicle({ ...state, speed }, { ...controls, steer: 1 }, spec, 1 / 120);
        }
        return state.yawRate;
      };
      expect(measure(15)).toBeGreaterThan(0.65);
      expect(measure(40)).toBeGreaterThan(0.25);
      expect(measure(40)).toBeLessThan(measure(15) * 0.5);
    }
  });

  it('retains the ability to perform a handbrake turn', () => {
    let state = { ...createVehicleState(), speed: 10 };
    for (let i = 0; i < 600; i += 1) {
      state = stepVehicle(state, { ...controls, throttle: 1, steer: 1, handbrake: true }, PAPER_DART, 1 / 120);
    }
    expect(Math.abs(state.yaw)).toBeGreaterThan(150 * Math.PI / 180);
  });

  it('does not apply tire drive or steering in the air', () => {
    const state = { ...createVehicleState(), speed: 20, steering: 1 };
    const air = stepVehicle(state, { ...controls, throttle: 1, steer: 1 }, PAPER_DART, 0.1,
      { lateralOffset: 0, halfWidth: 8, airborne: true });
    const ground = stepVehicle(state, { ...controls, throttle: 1, steer: 1 }, PAPER_DART, 0.1);
    expect(air.speed).toBeLessThan(state.speed);
    expect(ground.speed).toBeGreaterThan(state.speed);
    expect(air.yawRate).toBe(0);
    expect(ground.yawRate).toBeGreaterThan(0);
  });

  it('accelerates without exceeding the car top speed', () => {
    const state = run(createVehicleState(), { ...controls, throttle: 1 }, 1);
    expect(state.speed).toBeGreaterThan(0);
    expect(state.speed).toBeLessThanOrEqual(PAPER_DART.topSpeed / 3.6);
  });

  it('coasts down monotonically without reversing', () => {
    let state = run(createVehicleState(), { ...controls, throttle: 1 }, 1);
    let previous = state.speed;
    for (let i = 0; i < 600; i += 1) {
      state = stepVehicle(state, controls, PAPER_DART, 1 / 120);
      expect(state.speed).toBeLessThanOrEqual(previous);
      expect(state.speed).toBeGreaterThanOrEqual(0);
      previous = state.speed;
    }
  });

  it('holds service braking at zero indefinitely and brakes reverse motion without crossing zero',()=>{
    const stopped=run({...createVehicleState(),speed:10},{...controls,brake:1},3);
    expect(stopped.speed).toBe(0);
    expect(run(stopped,{...controls,brake:1},5).speed).toBe(0);
    let reverse={...createVehicleState(),speed:-5};
    for(let i=0;i<360;i++)reverse=stepVehicle(reverse,{...controls,brake:1},PAPER_DART,1/120,{lateralOffset:0,halfWidth:8,gear:REVERSE_GEAR});
    expect(reverse.speed).toBe(0);
  });
  it('accelerates backward only with selected reverse gear and throttle',()=>{
    let state=createVehicleState();
    for(let i=0;i<600;i++)state=stepVehicle(state,{...controls,throttle:1},PAPER_DART,1/120,{lateralOffset:0,halfWidth:8,gear:REVERSE_GEAR});
    expect(state.speed).toBeLessThan(-2);expect(state.speed).toBeGreaterThanOrEqual(-MAX_REVERSE);
    expect(state.z).toBeGreaterThan(0);
    expect(selectDirection(3,5,true)).toBe(3);expect(selectDirection(1,0,false)).toBe(1);
    expect(selectDirection(1,0,true)).toBe(REVERSE_GEAR);expect(selectDirection(REVERSE_GEAR,0,true)).toBe(1);
  });
  it('turns the rear of the car toward the steering input in reverse without swapping pedal roles',()=>{
    const ctx={lateralOffset:0,halfWidth:8,gear:REVERSE_GEAR};
    let state={...createVehicleState(),speed:-3};
    for(let i=0;i<60;i++)state=stepVehicle(state,{...controls,steer:1,throttle:1},PAPER_DART,1/120,ctx);
    expect(state.yaw).toBeGreaterThan(0);
    expect(state.z).toBeGreaterThan(0);
    expect(state.x).toBeGreaterThan(0);
  });
  it('selects actual automatic forward gears with hysteresis',()=>{
    expect(automaticGear(1,0,50)).toBe(1);
    expect(automaticGear(1,13,50)).toBe(2);
    expect(automaticGear(2,11,50)).toBe(2);
    expect(automaticGear(2,8,50)).toBe(1);
    expect(automaticGear(1,49,50)).toBe(5);
    expect(automaticGear(REVERSE_GEAR,0,50)).toBe(REVERSE_GEAR);
  });
  it('produces visible controlled side slip during a handbrake turn and recovers when released',()=>{
    let state={...createVehicleState(),speed:20};
    for(let i=0;i<80;i++)state=stepVehicle({...state,speed:20},{...controls,steer:1,handbrake:true,throttle:1},PAPER_DART,1/120);
    expect(driftAngle(state)).toBeGreaterThan(10);
    for(let i=0;i<180;i++)state=stepVehicle({...state,speed:20},controls,PAPER_DART,1/120);
    expect(driftAngle(state)).toBeLessThan(1);
  });

  it('handbrake decelerates more than coasting and permits acceleration', () => {
    const initial = createVehicleState();
    initial.speed = 20;
    const coast = run({ ...initial }, controls, 1);
    const handbrake = run({ ...initial }, { ...controls, handbrake: true }, 1);
    expect(initial.speed - handbrake.speed).toBeGreaterThan(initial.speed - coast.speed);

    const acceleratingWithHandbrake = run(
      createVehicleState(),
      { ...controls, throttle: 1, handbrake: true },
      1,
    );
    expect(acceleratingWithHandbrake.speed).toBeGreaterThan(0);
  });

  it('steering right turns yaw clockwise in the world convention', () => {
    const state = createVehicleState();
    state.speed = 12;
    const turned = stepVehicle(state, { ...controls, steer: 1 }, PAPER_DART, 1 / 60);
    expect(turned.yaw).toBeLessThan(state.yaw);
    expect(turned.x).toBeGreaterThan(state.x);
  });

  it('builds lateral drift velocity and carries that slip into world displacement', () => {
    const initial = createVehicleState();
    initial.speed = 15;
    let drifting = initial;
    let noSideSlip = initial;
    for (let i = 0; i < 60; i += 1) {
      const input = { ...controls, steer: 1, handbrake: true };
      drifting = stepVehicle(drifting, input, PAPER_DART, 1 / 120);
      noSideSlip = {
        ...stepVehicle(noSideSlip, input, PAPER_DART, 1 / 120),
        lateralSpeed: 0,
      };
    }
    expect(drifting.lateralSpeed).toBeLessThan(-0.5);
    expect(drifting.x).toBeLessThan(noSideSlip.x);
  });

  it('slows progressively off road without clamping position or speed', () => {
    const state = createVehicleState(12, 0, 0);
    state.speed = 40;
    const outside = stepVehicle(state, controls, PAPER_DART, 1 / 120, {
      lateralOffset: 9,
      halfWidth: 8,
    });
    const onRoad = stepVehicle(state, controls, PAPER_DART, 1 / 120);
    expect(outside.speed).toBeLessThan(onRoad.speed);
    expect(outside.speed).toBeGreaterThan(39);
    expect(outside.x).toBe(12);
    expect(outside.z).toBeLessThan(0);
  });

  it('builds and releases steering and yaw gradually', () => {
    const initial = createVehicleState();
    initial.speed = 15;
    const first = stepVehicle(initial, { ...controls, steer: 1 }, PAPER_DART, 1 / 120);
    expect(first.steering).toBeGreaterThan(0);
    expect(first.steering).toBeLessThan(0.1);
    const turning = run(initial, { ...controls, steer: 1 }, 0.5);
    const released = stepVehicle(turning, controls, PAPER_DART, 1 / 120);
    expect(released.yawRate).toBeGreaterThan(0);
    expect(released.yaw).toBeLessThan(turning.yaw);
  });

  it('can restart from rest or a small rollback on a steep wet fold',()=>{
    for(const spec of CARS)for(const gear of [1,REVERSE_GEAR]){
      const direction=gear===1?1:-1;
      let state={...createVehicleState(),speed:-direction*.03};
      for(let i=0;i<120;i++)state=stepVehicle(state,{...controls,throttle:1},spec,1/120,{lateralOffset:0,halfWidth:6.5,gear,grip:.75,slope:direction*.45});
      expect(state.speed*direction).toBeGreaterThan(.15);
    }
  });
  it('loses speed uphill and gains speed downhill', () => {
    const state = createVehicleState();
    state.speed = 15;
    const uphill = stepVehicle(state, controls, PAPER_DART, 1 / 120, { lateralOffset: 0, halfWidth: 8, slope: 0.1 });
    const downhill = stepVehicle(state, controls, PAPER_DART, 1 / 120, { lateralOffset: 0, halfWidth: 8, slope: -0.1 });
    expect(uphill.speed).toBeLessThan(downhill.speed);
  });

  it('limits acceleration by manual gear without instantly slowing a downshift', () => {
    let first = createVehicleState();
    let third = createVehicleState();
    const throttle = { ...controls, throttle: 1 };
    for (let i = 0; i < 1800; i += 1) {
      first = stepVehicle(first, throttle, PAPER_DART, 1 / 120, { lateralOffset: 0, halfWidth: 8, gear: 1 });
      third = stepVehicle(third, throttle, PAPER_DART, 1 / 120, { lateralOffset: 0, halfWidth: 8, gear: 3 });
    }
    expect(first.speed).toBeLessThan(PAPER_DART.topSpeed / 3.6 * 0.28);
    expect(third.speed).toBeGreaterThan(first.speed + 5);
    const downshift = stepVehicle(third, throttle, PAPER_DART, 1 / 120, { lateralOffset: 0, halfWidth: 8, gear: 1 });
    expect(downshift.speed).toBeGreaterThan(third.speed - 0.1);
  });

  it('preserves low-speed steering in the rain but produces outward slip under cornering load', () => {
    const dryRoad = { lateralOffset: 0, halfWidth: 8, grip: 1 };
    const wetRoad = { ...dryRoad, grip: 0.75 };
    const gentle = { ...createVehicleState(), speed: 5, steering: 0.2 };
    const input = { ...controls, steer: 0.2 };
    const dryGentle = stepVehicle(gentle, input, PAPER_DART, 1 / 120, dryRoad);
    const wetGentle = stepVehicle(gentle, input, PAPER_DART, 1 / 120, wetRoad);
    expect(wetGentle.yawRate).toBeCloseTo(dryGentle.yawRate, 6);

    let dry = { ...createVehicleState(), speed: 20, steering: 1 };
    let wet = { ...dry };
    for (let i = 0; i < 120; i += 1) {
      dry = stepVehicle({ ...dry, speed: 20 }, { ...controls, steer: 1 }, PAPER_DART, 1 / 120, dryRoad);
      wet = stepVehicle({ ...wet, speed: 20 }, { ...controls, steer: 1 }, PAPER_DART, 1 / 120, wetRoad);
    }
    expect(wet.yawRate).toBeLessThan(dry.yawRate);
    expect(dry.lateralSpeed).toBeCloseTo(0);
    expect(wet.lateralSpeed).toBeLessThan(-2);
    const withSlip = stepVehicle(wet, { ...controls, steer: 1 }, PAPER_DART, 1 / 120, wetRoad);
    const withoutSlip = stepVehicle({ ...wet, lateralSpeed: 0 }, { ...controls, steer: 1 },
      PAPER_DART, 1 / 120, wetRoad);
    const sideways = (withSlip.x - withoutSlip.x) * Math.cos(withSlip.yaw) -
      (withSlip.z - withoutSlip.z) * Math.sin(withSlip.yaw);
    expect(sideways).toBeLessThan(-0.02);
    const wetStraight = stepVehicle({ ...gentle, steering: 0 }, controls, PAPER_DART, 1 / 120, wetRoad);
    expect(wetStraight.lateralSpeed).toBe(0);
  });

  it('retains existing sideslip longer on wet roads', () => {
    const initial = { ...createVehicleState(), speed: 20, lateralSpeed: 3 };
    const dry = stepVehicle(initial, controls, PAPER_DART, 0.1, { lateralOffset: 0, halfWidth: 8, grip: 1 });
    const wet = stepVehicle(initial, controls, PAPER_DART, 0.1, { lateralOffset: 0, halfWidth: 8, grip: 0.75 });
    expect(wet.lateralSpeed).toBeGreaterThan(dry.lateralSpeed);
  });

  it('increases braking distance and reduces driven acceleration on wet roads', () => {
    const stop = (grip: number) => {
      let state = { ...createVehicleState(), speed: 20 };
      for (let i = 0; i < 600 && state.speed > 0; i += 1) {
        state = stepVehicle(state, { ...controls, brake: 1 }, PAPER_DART, 1 / 120,
          { lateralOffset: 0, halfWidth: 8, grip });
      }
      expect(state.speed).toBe(0);
      return -state.z;
    };
    expect(stop(0.75)).toBeGreaterThan(stop(1) + 2);
    const dry = stepVehicle(createVehicleState(), { ...controls, throttle: 1 }, PAPER_DART, 0.1,
      { lateralOffset: 0, halfWidth: 8, grip: 1 });
    const wet = stepVehicle(createVehicleState(), { ...controls, throttle: 1 }, PAPER_DART, 0.1,
      { lateralOffset: 0, halfWidth: 8, grip: 0.75 });
    expect(wet.speed).toBeLessThan(dry.speed);
    expect(wet.speed).toBeGreaterThan(0);
  });

  it('also reduces handbrake and reverse traction in the rain', () => {
    const dryRoad = { lateralOffset: 0, halfWidth: 8, grip: 1 };
    const wetRoad = { ...dryRoad, grip: 0.75 };
    const moving = { ...createVehicleState(), speed: 20 };
    const handbrake = { ...controls, handbrake: true };
    const dryStop = stepVehicle(moving, handbrake, PAPER_DART, 0.1, dryRoad);
    const wetStop = stepVehicle(moving, handbrake, PAPER_DART, 0.1, wetRoad);
    expect(wetStop.speed).toBeGreaterThan(dryStop.speed);
    const reversing = { ...createVehicleState(), speed: -1, reverseHold: 1 };
    const dryReverse = stepVehicle(reversing, { ...controls, throttle: 1 }, PAPER_DART, 0.1, {...dryRoad,gear:REVERSE_GEAR});
    const wetReverse = stepVehicle(reversing, { ...controls, throttle: 1 }, PAPER_DART, 0.1, {...wetRoad,gear:REVERSE_GEAR});
    expect(wetReverse.speed).toBeGreaterThan(dryReverse.speed);
  });
});
