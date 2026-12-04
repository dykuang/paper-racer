import './ui/styles.css';
import { Game } from './game/Game';
import { PAPER_LOOP, TUTORIAL_TRACK } from './world/TrackData';
import { buildTrack } from './world/TrackBuilder';
import { RaceSession } from './game/RaceSession';
import { createVehicleState, stepVehicle } from './vehicle/Vehicle';
import { PAPER_DART } from './vehicle/carData';
import { TutorialDirector, type TutorialTelemetry } from './game/TutorialDirector';
import { TUTORIAL_STATIONS } from './world/TutorialData';
import { validateNickname } from './game/Settings';
import { generateObstacles, largestGap } from './world/Obstacles';
import { resolveCircleCollisions } from './world/colliders';

if (new URLSearchParams(location.search).get('selftest') === '1') {
  runSelfTest();
}

const game = new Game();
game.start();

function runSelfTest(): void {
  const telemetry = (patch: Partial<TutorialTelemetry> = {}): TutorialTelemetry => ({
    speed: 0,
    alongS: 0,
    lateralOffset: 0,
    throttle: 0,
    brake: 0,
    handbrake: false,
    ...patch,
  });

  const stationOne = (speed: number): boolean => {
    const director = new TutorialDirector(telemetry({ alongS: 20 }), 1);
    director.update(telemetry({ alongS: 29, speed: 10 }), 1 / 60);
    return director.update(telemetry({ alongS: 31, speed }), 1 / 60) === 'passed';
  };

  const stationTwo = (brake: number): boolean => {
    const director = new TutorialDirector(telemetry({ alongS: 46, speed: 13 }), 2);
    director.update(telemetry({ alongS: 47, speed: 13, throttle: 1 }), 0.1);
    director.update(telemetry({ alongS: 48, speed: 13 }), 0.1);
    return director.update(telemetry({ alongS: 50, speed: 9.9, brake }), 0.1) === 'passed';
  };

  const stationThree = (): boolean => {
    const director = new TutorialDirector(telemetry({ alongS: 100 }), 3);
    for (let i = 0; i < 40; i += 1) {
      if (director.update(telemetry({ alongS: 100 }), 1 / 60) === 'passed') {
        return director.stepNumber === 4;
      }
    }
    return false;
  };

  const stationFour = (speed: number): boolean => {
    const director = new TutorialDirector(telemetry({ alongS: 112 }), 4);
    director.update(telemetry({ alongS: 111, speed: -1 }), 1 / 60);
    return director.update(telemetry({ alongS: 95, speed }), 1 / 60) === 'passed';
  };

  const stationFive = (offset: number, collided = false): boolean => {
    const director = new TutorialDirector(telemetry({ alongS: 138 }), 5);
    director.update(telemetry({ alongS: 149.9, speed: 10, lateralOffset: -4 }), 1 / 60);
    const first = director.update(telemetry({ alongS: 150.1, speed: 10, lateralOffset: offset, collidedThisFrame: collided }), 1 / 60);
    if (first !== 'active') return first === 'passed';
    director.update(telemetry({ alongS: 175.1, speed: 10, lateralOffset: 4 }), 1 / 60);
    return director.update(telemetry({ alongS: 200.1, speed: 10, lateralOffset: -4 }), 1 / 60) === 'passed';
  };

  const stationSix = (): boolean => {
    const director = new TutorialDirector(telemetry({ alongS: 236 }), 6);
    let result = 'idle';
    for (let i = 0; i < 40 && result !== 'passed'; i += 1) {
      result = director.update(
        telemetry({ alongS: 236 + i * 0.05, yaw: i * 0.1, handbrake: true }),
        1 / 60,
      );
    }
    return result === 'passed';
  };

  const stationSeven = (): boolean => {
    const director = new TutorialDirector(telemetry({ alongS: 320 }), 7);
    director.update(telemetry({ alongS: 321, cameraMode: 'third' }), 1 / 60);
    director.update(telemetry({ alongS: 322, cameraMode: 'first' }), 1 / 60);
    return director.update(telemetry({ alongS: 323, cameraMode: 'third' }), 1 / 60) === 'passed';
  };

  const stationEight = (): boolean => {
    const director = new TutorialDirector(telemetry({ alongS: 390 }), 8);
    return director.update(telemetry({ alongS: 391, inputMode: 'keyboard' }), 1 / 60) === 'skipped' && director.complete;
  };

  const checks: Array<[string, () => boolean]> = [
    ['赛道采样生成', () => buildTrack(PAPER_LOOP).samples.length === 1001],
    ['开放教学赛道不闭合', () => buildTrack(TUTORIAL_TRACK).def.closed === false],
    ['教学站点均落在赛道范围内', () => {
      const length = buildTrack(TUTORIAL_TRACK).length;
      return TUTORIAL_STATIONS.every((station, index) =>
        station.activateAt <= length &&
        (index === 0 || station.activateAt > TUTORIAL_STATIONS[index - 1]!.activateAt));
    }],
    ['圈数顺序检查点', () => {
      const session = new RaceSession(3, 'selftest', 'paper-loop');
      session.update(0, 0);
      return session.snapshot().lap === 1 && session.snapshot().nextCheckpoint === 1;
    }],
    ['开放赛道不产生圈数', () => {
      const session = new RaceSession(3, 'selftest', 'tutorial');
      for (let i = 0; i <= 100; i += 1) session.update(i / 100, 0.1);
      return session.snapshot().lap === 1 && session.snapshot().splitTimes.length === 0;
    }],
    ['键盘加速物理', () => {
      let state = createVehicleState();
      for (let i = 0; i < 120; i += 1) {
        state = stepVehicle(state, { steer: 0, throttle: 1, brake: 0, handbrake: false }, PAPER_DART, 1 / 120);
      }
      return state.speed > 0 && state.speed <= PAPER_DART.topSpeed / 3.6;
    }],
    ['障碍种子复现与安全通道', () => {
      const track = buildTrack(PAPER_LOOP);
      const obstacles = generateObstacles(track, 123456);
      return obstacles.length > 0 &&
        JSON.stringify(obstacles) === JSON.stringify(generateObstacles(track, 123456)) &&
        obstacles.every((obstacle) => largestGap(track.def.width / 2,
          obstacles.filter((other) => other.alongS === obstacle.alongS)) >= 3.5) &&
        generateObstacles(buildTrack(TUTORIAL_TRACK), 123456).length === 0;
    }],
    ['障碍碰撞推出与减速', () => {
      const result = resolveCircleCollisions({ x: 0, z: 0, yaw: 0, speed: 10 },
        [{ x: 0, z: -2, radius: 0.6 }]);
      return result.hit && result.speed < 10 && result.z > 0;
    }],
    ['昵称长度与重名校验', () =>
      !validateNickname('a', []).ok &&
      validateNickname('  纸车手  ', []).ok &&
      !validateNickname('纸车手', ['纸车手']).ok &&
      !validateNickname('一二三四五六七八九十一二三', []).ok],
    ['教学 1 起步速度判定', () => stationOne(12) && !stationOne(9)],
    ['教学 2 滑行减速判定', () => stationTwo(0) && !stationTwo(1)],
    ['教学 3 停车判定', stationThree],
    ['教学 4 倒车判定', () => stationFour(-2.5) && !stationFour(2)],
    ['教学 5 蛇形门判定', () => stationFive(-4) && !stationFive(0) && !stationFive(-4, true)],
    ['教学 6 手刹掉头判定', stationSix],
    ['教学 7 视角序列判定', stationSeven],
    ['教学 8 无手势自动跳过', stationEight],
    ['教学严格顺序推进', () => {
      const director = new TutorialDirector(telemetry({ alongS: 46, speed: 0 }), 2);
      for (let i = 0; i < 100; i += 1) director.update(telemetry({ alongS: 100, speed: 0 }), 1 / 60);
      return director.stepNumber === 2;
    }],
  ];

  const output = document.querySelector<HTMLElement>('#selftest');
  if (!output) return;
  output.hidden = false;
  const rows = checks.map(([name, check]) => {
    try {
      return { name, passed: check() };
    } catch (error) {
      return { name, passed: false, error: String(error) };
    }
  });
  const passed = rows.filter((row) => row.passed).length;
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'selftest-close';
  close.setAttribute('aria-label', '关闭自检结果');
  close.textContent = '×';
  close.addEventListener('click', () => { output.hidden = true; });
  const summary = document.createElement('div');
  const heading = document.createElement('strong');
  heading.textContent = `SELFTEST ${passed}/${rows.length}`;
  summary.append(heading);
  for (const row of rows) {
    const line = document.createElement('div');
    line.textContent = `${row.passed ? 'PASS' : 'FAIL'} ${row.name}${'error' in row ? ` (${row.error})` : ''}`;
    summary.append(line);
  }
  output.replaceChildren(close, summary);
  output.hidden = false;
  if (passed === rows.length) window.setTimeout(() => { output.hidden = true; }, 5000);
}
