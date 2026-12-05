// Copied into a temporary benchmark checkout by render-benchmark.mjs.
import './ui/styles.css';
import { Game } from './game/Game';
import { getTrackDef } from './world/TrackData';

// The benchmark owns scheduling from construction onward. No competing
// production rAF may consume key edges, advance physics or reset visual clocks.
const realRAF = window.requestAnimationFrame.bind(window);
window.requestAnimationFrame = () => 0;
let game;
try { game = new Game(); } finally { window.requestAnimationFrame = realRAF; }
const renderer = game.renderer;
const gl = renderer.getContext();
const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
const debug = gl.getExtension('WEBGL_debug_renderer_info');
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
  game.keyboard.clearAll();
  clock = performance.now();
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
    triangles: renderer.info.render.triangles,
    biome: (game.scenery??game.world?.children.find(o=>o.name.startsWith('biome-'))) ? (game.scenery??game.world.children.find(o=>o.name.startsWith('biome-'))).children.filter(o=>o.isInstancedMesh&&o.visible&&o.count>0).reduce((acc,o)=>{acc.instances+=o.count;acc.triangles+=o.count*(o.geometry.index?.count??o.geometry.getAttribute('position').count)/3;return acc;},{instances:0,triangles:0}) : null };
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
  uiState() {return {gear:game.gear,speed:game.vehicle.speed,x:game.vehicle.x,z:game.vehicle.z,manual:game.account.manualTransmission,state:game.state,grounded:game.vertical.grounded};},
  flushKeys() {game.handleKeys();game.updateHud();return this.uiState();},
  resetUI() {game.placeVehicleAt(90);game.keyboard.clearAll();game.updateHud();return this.uiState();},
  // Drive the actual fixed-step handler using keyboard events delivered by Playwright.
  async driveKeys(frames) {
    const before=game.vehicle.speed;
    const keyboard=game.keyboard;
    for(let i=0;i<frames;i++) {game.simulateStep(keyboard.update(1/120),1/120);}
    game.updateHud();return {before,speed:game.vehicle.speed,gear:game.gear};
  },
  async motionCheck(mode) {
    game.reducedMotion=false;game.placeVehicleAt(90);
    const track=game.track, origin=game.vehicle;
    game.previousSpeed=0;game.speedEffect=0;
    const braking=mode==='brake', drifting=mode==='drift';
    for(let i=0;i<20;i++){
      const distance=90+i*0.5; const s=track.samples.find(s=>s.distance>=distance);
      game.vehicle={...origin,x:s.position.x,z:s.position.z,speed:35,lateralSpeed:drifting?5:0,yaw:Math.atan2(-s.tangent.x,-s.tangent.z)};
      game.vertical={y:s.position.y,speed:0,grounded:true};game.lastTrackIndex=track.samples.indexOf(s);
      game.lastInput={steer:drifting?0.8:0,throttle:braking||drifting?0:1,brake:braking?0.8:0,handbrake:drifting};
      game.motion.recordTrail(track,game.vehicle,game.lastInput,true,game.lastTrackIndex);
      game.syncCar(1/60);clock+=1000/60;window.requestAnimationFrame=()=>0;try{game.frame(clock);}finally{window.requestAnimationFrame=realRAF;}
    }
    const canvas=document.querySelector('#speed-lines'), data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    let pixels=0;for(let i=3;i<data.length;i+=4)if(data[i]>90)pixels++;
    return {pixels,overlay:!canvas.hidden,marks:game.motion.visibleMarkCount,visible:game.motion.root.getObjectByName('paper-skid-marks').visible,glError:gl.getError()};
  },
  uiPose(speed = 0, lateral = 0) {
    game.vehicle.speed = speed; game.vehicle.lateralSpeed = lateral;
    game.vertical.grounded = true;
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
    const sampleDistance = i => i * game.track.length / frames;
    let previous = await nextFrame();
    for (let i = 0; i < frames; i++) {
      const timestamp = await nextFrame();
      cadence.push(timestamp - previous); previous = timestamp;
      cpu.push(draw(sampleDistance(i), queries));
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
