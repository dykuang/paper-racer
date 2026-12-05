// Copied into a temporary benchmark checkout by render-benchmark.mjs.
import './ui/styles.css';
import { Game } from './game/Game';
import { getTrackDef } from './world/TrackData';

const game = new Game();
const renderer = game.renderer;
const gl = renderer.getContext();
const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
const debug = gl.getExtension('WEBGL_debug_renderer_info');
const realRAF = window.requestAnimationFrame.bind(window);
let clock = performance.now();
const route = new URLSearchParams(location.search);
const trackId = route.get('track');
const seed = Number(route.get('seed'));
const nextFrame = () => new Promise(resolve => realRAF(resolve));

function prepare() {
  game.state = 'racing';
  game.countdownElement.hidden = true;
  // Isolate rendering from variable wall-clock physics. Use the SAME original game frame
  // for both commits, with identical scripted camera/car poses and visual simulation dt.
  game.tickDrive = () => {};
  game.lastFrame = clock;
  game.lighting?.updateEnvironment?.(5);
  game.sky?.update?.(5, game.camera, renderer);
}
prepare();

function draw(distance, gpuQueries) {
  game.placeVehicleAt(distance);
  game.vehicle.speed = 20;
  clock += 1000 / 60;
  let query;
  if (timer && gpuQueries) {
    query = gl.createQuery();
    if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
  }
  // The production frame schedules its successor; the benchmark owns the schedule.
  window.requestAnimationFrame = () => 0;
  const start = performance.now();
  try { game.frame(clock); } finally {
    window.requestAnimationFrame = realRAF;
    if (query) { gl.endQuery(timer.TIME_ELAPSED_EXT); gpuQueries.push(query); }
  }
  const cpu = performance.now() - start;
  const error = gl.getError();
  if (error !== gl.NO_ERROR) throw Error('WebGL error: ' + error);
  return cpu;
}
function resources() {
  return { geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures,
    programs: renderer.info.programs?.length ?? null, calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles };
}
async function resolveGPU(queries) {
  if (!timer || !queries.length) return { samples: [], reason: 'timer query unavailable' };
  const deadline = performance.now() + 5000;
  let invalid = false;
  const samples = [];
  try {
    for (const query of queries) {
      while (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE) && performance.now() < deadline) {
        await nextFrame();
        invalid ||= Boolean(gl.getParameter(timer.GPU_DISJOINT_EXT));
      }
      if (gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) samples.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
    }
    invalid ||= Boolean(gl.getParameter(timer.GPU_DISJOINT_EXT));
    return invalid || samples.length !== queries.length
      ? { samples: [], reason: invalid ? 'GPU disjoint' : 'timer query timeout' }
      : { samples, reason: null };
  } finally { for (const query of queries) gl.deleteQuery(query); }
}
window.paperBenchmark = {
  // Only called on a candidate with the Paper Interface HUD. Use the real Game
  // handlers and UI state; synthetic poses isolate the UI from physics scheduling.
  uiPose(speed = 0, lateral = 0) {
    game.vehicle.speed = speed; game.vehicle.lateralSpeed = lateral;
    game.updateHud();
    renderer.render(game.scene,game.camera);
    return { gear: game.gear, speed: game.vehicle.speed, drift: !document.querySelector('#drift-indicator').hidden };
  },
  environment: () => ({ vendor: debug ? gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
    renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    glVersion: gl.getParameter(gl.VERSION), width: gl.drawingBufferWidth, height: gl.drawingBufferHeight,
    dpr: devicePixelRatio, userAgent: navigator.userAgent, timerQuery: Boolean(timer),
    track: game.track.def.id, layout: game.track.def.layoutId ?? null, trackLength: game.track.length,
    quality: game.settings.shadowQuality?.() ?? 'legacy' }),
  async capture(distance) {
    await nextFrame();
    draw(distance);
    await nextFrame();
  },
  async run(warmup, frames) {
    for (let i = 0; i < warmup; i++) { await nextFrame(); draw(90); }
    const cpu = [], cadence = [], queries = [], draws = [];
    let previous = await nextFrame();
    for (let i = 0; i < frames; i++) {
      const timestamp = await nextFrame();
      cadence.push(timestamp - previous); previous = timestamp;
      cpu.push(draw(i * 2.5, queries));
      draws.push(resources());
    }
    const gpu = await resolveGPU(queries);
    return { cpu, cadence, gpu, draws, resources: resources() };
  },
  async restartCheck(repeats) {
    const observations = [];
    for (let i = 0; i <= repeats; i++) {
      if (i) {
        game.startRace(game.account, game.spec, getTrackDef(trackId), seed);
        prepare();
      }
      await nextFrame(); draw(90);
      await nextFrame(); draw(90);
      observations.push(resources());
    }
    return observations;
  },
};
