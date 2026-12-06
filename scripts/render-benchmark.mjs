const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
import { spawn, execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import assert from 'node:assert/strict';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const baseline = process.env.BASELINE_DIR && resolve(process.env.BASELINE_DIR);
assert(baseline && baseline !== root, 'Set BASELINE_DIR to a separate matched baseline checkout');
const out = resolve(process.env.BENCHMARK_OUT || resolve(root,'benchmark-results'));
const frames = Number(process.env.BENCHMARK_FRAMES || 60);
const warmup = Number(process.env.BENCHMARK_WARMUP || 30);
assert(Number.isInteger(frames) && frames >= 20 && frames <= 600);
assert(Number.isInteger(warmup) && warmup >= 10 && warmup <= 300);
const viewport = { width: 960, height: 540 };
const scenarios = [
  { track: 'paper-loop', weather: 'clear', time: 'day' },
  { track: 'fold-valley', weather: 'rain', time: 'day' },
  { track: 'kraft-canyon', weather: 'clear', time: 'night' },
  { track: 'sysu-zhuhai', weather: 'fog', time: 'day' },
];
const qualities = ['low','medium','high'];
const seed = 42;
const sha = path => execFileSync('git',['rev-parse','HEAD'],{cwd:path,encoding:'utf8'}).trim();
const harness = await readFile(resolve(root,'scripts/render-benchmark-entry.js'),'utf8');
await mkdir(out,{recursive:true});
const servers = [];
const temporary = [];
let browser;
const sleep = ms => new Promise(r => setTimeout(r,ms));
const summary = values => {
  if (!values.length) return null;
  const sorted = [...values].sort((a,b)=>a-b);
  return { count: sorted.length, median: sorted[Math.ceil(sorted.length*.5)-1], p95: sorted[Math.ceil(sorted.length*.95)-1] };
};
const round = value => value == null ? 'N/A' : value.toFixed(2);
const warnings = [];
const errors = [];
const report = { schema: 1, baseline: sha(baseline), candidate: sha(root), host: { platform: os.platform(),
  release: os.release(), cpu: os.cpus()[0]?.model, cores: os.cpus().length, memoryBytes: os.totalmem(), node: process.version },
  viewport, seed, warmup, frames, sampleRoute: 'evenly spaced poses across entire route, 60 Hz fixed visual dt, chase camera, Paper Dart', runs: [], warnings, errors };

async function serve(dir, port) {
  // Separate temporary HTML entry and module; never edit the game's source files.
  const html = await readFile(resolve(dir,'index.html'),'utf8');
  const htmlPath = resolve(dir,'benchmark-temp.html'), jsPath = resolve(dir,'src/benchmark-temp.js');
  assert(html.includes('/src/main.ts'));
  await writeFile(htmlPath, html.replace('/src/main.ts','/src/benchmark-temp.js'), {flag:'wx'}); temporary.push(htmlPath);
  await writeFile(jsPath,harness,{flag:'wx'}); temporary.push(jsPath);
  const child = spawn(process.execPath,[resolve(dir,'node_modules/vite/bin/vite.js'),'--host','127.0.0.1','--port',String(port),'--strictPort'],{cwd:dir,stdio:'inherit'});
  servers.push(child);
  const url = 'http://127.0.0.1:' + port;
  for(let i=0;i<120;i++) {
    if(child.exitCode !== null) throw Error('Vite exited: '+child.exitCode);
    try { if((await fetch(url+'/benchmark-temp.html')).ok) return url; } catch {}
    await sleep(250);
  }
  throw Error('Vite startup timeout');
}
async function run(url, version, scenario, quality) {
  const context = await browser.newContext({viewport,deviceScaleFactor:1});
  const page = await context.newPage();
  const id = [version,scenario.track,scenario.weather,scenario.time,quality].join('-');
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('console', msg => {
    if(msg.type()==='error' && /WebGL|THREE|shader|GL_INVALID/i.test(msg.text())) pageErrors.push(msg.text());
  });
  try {
    await page.addInitScript(q => localStorage.setItem('paper-racer:shadow-quality:v1',q), quality);
    const params = new URLSearchParams({...scenario,scene:'race',seed:String(seed),car:'paper-dart'});
    await page.goto(url+'/benchmark-temp.html?'+params,{waitUntil:'load'});
    await page.waitForFunction(()=>Boolean(window.paperBenchmark),undefined,{timeout:60000});
    const environment = await page.evaluate(()=>window.paperBenchmark.environment());
    assert.equal(environment.track, scenario.track);
    assert.equal(environment.width, viewport.width);
    assert.equal(environment.height, viewport.height);
    assert.equal(environment.quality,quality, id+' quality mismatch');
    const measurement = await page.evaluate(({warmup,frames})=>window.paperBenchmark.run(warmup,frames),{warmup,frames});
    await page.evaluate(()=>window.paperBenchmark.capture(90));
    const screenshot = id+'.png';
    await page.screenshot({path:resolve(out,screenshot)});
    const restarts = version==='after' ? await page.evaluate(()=>window.paperBenchmark.restartCheck(3)) : [];
    const result = { id, version, scenario, quality, environment, screenshot,
      drawCalls:summary(measurement.draws.map(x=>x.calls)), triangles:summary(measurement.draws.map(x=>x.triangles)),
      biomeTriangles:summary(measurement.draws.flatMap(x=>x.biome?[x.biome.triangles]:[])),
      cpu:summary(measurement.cpu), cadence:summary(measurement.cadence), gpu:summary(measurement.gpu.samples),
      gpuUnavailableReason:measurement.gpu.reason, resources:measurement.resources, raw:measurement, restarts, pageErrors };
    report.runs.push(result);
    assert.equal(measurement.cpu.length, frames);
    assert(measurement.cpu.every(x=>Number.isFinite(x)&&x>=0));
    assert(measurement.draws.every(x=>x.calls>0&&x.triangles>0),'empty scene');
    if(pageErrors.length) errors.push(id+': '+pageErrors.join('; '));
    if(restarts.length) for(const key of ['geometries','textures']) {
      if(restarts.at(-1)[key] > restarts[0][key]+2) errors.push(id+': '+key+' grew across 3 same-scene restarts: '+restarts.map(r=>r[key]).join(', '));
    }
    console.log(id+' CPU median/p95 '+round(result.cpu.median)+'/'+round(result.cpu.p95)+' ms; rAF p95 '+round(result.cadence.p95)+' ms; GPU p95 '+round(result.gpu?.p95)+' ms');
  } catch(e) { errors.push(id+': '+String(e)); console.error(id,e); }
  finally { await context.close(); }
}
async function checkInterface(url) {
  // UI checks are independent of the performance samples and use actual DOM controls.
  const context=await browser.newContext({viewport,deviceScaleFactor:1});
  const page=await context.newPage(), failures=[];
  let stage='login';
  const step = name => {stage=name;console.log('UI smoke: '+name);};
  page.on('pageerror',e=>failures.push(e.message));
  try {
    await page.goto(url+'/',{waitUntil:'load'});
    await page.locator('.model-box-cover').waitFor({state:'visible'});
    await page.screenshot({path:resolve(out,'ui-login-desktop.png')});
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:resolve(out,'ui-login-mobile.png')});
    await page.setViewportSize(viewport);
    step('campus HUD');
    await page.goto(url+'/benchmark-temp.html?scene=race&track=sysu-zhuhai&seed=42&weather=clear&time=day&car=paper-dart',{waitUntil:'load'});
    await page.waitForFunction(()=>Boolean(window.paperBenchmark),undefined,{timeout:60000});
    await page.evaluate(()=>window.paperBenchmark.uiPose(0,0));
    assert.equal(await page.locator('#gear-display').textContent(),'1');
    await page.locator('#direction-button').click();
    assert.equal((await page.evaluate(()=>window.paperBenchmark.uiPose(0,0))).gear,-1);
    assert.equal(await page.locator('#gear-display').textContent(),'R');
    await page.evaluate(()=>window.paperBenchmark.uiPose(-5,0));
    await page.locator('#direction-button').click();
    assert.equal((await page.evaluate(()=>window.paperBenchmark.uiPose(-5,0))).gear,-1);
    await page.evaluate(()=>window.paperBenchmark.uiPose(0,0));
    await page.locator('#direction-button').click();
    assert.equal((await page.evaluate(()=>window.paperBenchmark.uiPose(0,0))).gear,1);
    assert(await page.locator('#map-legend').isVisible());
    step('keyboard reverse, throttle and braking');
    // Playwright sends actual DOM key events; drain the production edge handler
    // explicitly because the benchmark owns rAF. No wall-clock polling race.
    await page.evaluate(()=>{document.activeElement?.blur();window.paperBenchmark.resetUI();});
    const key = async k => {await page.keyboard.press(k);return page.evaluate(()=>window.paperBenchmark.flushKeys());};
    assert.equal((await key('r')).gear,-1);
    await page.keyboard.down('w');
    const backing=await page.evaluate(()=>window.paperBenchmark.driveKeys(40));
    await page.keyboard.up('w');assert(backing.speed<0,'R + throttle must reverse');
    await page.keyboard.down('s');const stopped=await page.evaluate(()=>window.paperBenchmark.driveKeys(120));await page.keyboard.up('s');assert(Math.abs(stopped.speed)<0.3,'brake must stop reverse');
    assert.equal((await key('r')).gear,1);
    step('transmission toggle');
    assert.equal((await key('m')).manual,true);
    await page.locator('#transmission-button').click();
    assert.equal((await page.evaluate(()=>window.paperBenchmark.uiState())).manual,false);
    step('speed lines under throttle, not braking or handbrake');
    const acceleration=await page.evaluate(()=>window.paperBenchmark.motionCheck('accelerate'));
    assert(acceleration.overlay&&acceleration.pixels>1000&&acceleration.glError===0,JSON.stringify(acceleration));
    await page.screenshot({path:resolve(out,'ui-speed-accelerating.png')});
    const effects=await page.evaluate(()=>window.paperBenchmark.motionCheck('brake'));
    assert(!effects.overlay&&effects.pixels===0&&effects.marks>0&&effects.visible&&effects.glError===0,JSON.stringify(effects));
    await page.screenshot({path:resolve(out,'ui-speed-braking.png')});
    const driftEffects=await page.evaluate(()=>window.paperBenchmark.motionCheck('drift'));
    assert(!driftEffects.overlay&&driftEffects.pixels===0&&driftEffects.marks>0&&driftEffects.visible&&driftEffects.glError===0,JSON.stringify(driftEffects));
    await page.screenshot({path:resolve(out,'ui-speed-drift.png')});
    report.effects={acceleration,braking:effects,drift:driftEffects};
    step('drift HUD and mobile layout');
    assert((await page.evaluate(()=>window.paperBenchmark.uiPose(20,6))).drift);
    assert(await page.locator('#drift-indicator').isVisible());
    await page.screenshot({path:resolve(out,'ui-drift-desktop.png')});
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:resolve(out,'ui-drift-mobile.png')});
    for(const selector of ['#gear-controls','#minimap','#pedals','.stats','#race-progress']){
      const box=await page.locator(selector).boundingBox();
      assert(box && box.x>=-1 && box.y>=-1 && box.x+box.width<=391 && box.y+box.height<=845,selector+' outside mobile viewport');
    }
    assert(!failures.length,failures.join('; '));
    report.ui={status:'passed',screenshots:['ui-login-desktop.png','ui-login-mobile.png','ui-drift-desktop.png','ui-drift-mobile.png','ui-speed-accelerating.png','ui-speed-braking.png','ui-speed-drift.png'],checks:['login cover','R/D stopped and moving interlock','selected gear','campus legend','drift readout','mobile bounds','R key and reverse throttle/brake','M and AT/MT live toggle','speed lines only on throttle; live skid mesh under brake/drift']};
  } catch(e) { errors.push('UI smoke ['+stage+']: '+String(e));report.ui={status:'failed',stage,error:String(e)}; }
  finally {await context.close();}
}
async function checkStorybook(url){
  const context=await browser.newContext({viewport,deviceScaleFactor:1});
  const page=await context.newPage(),failures=[];
  page.on('pageerror',e=>failures.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&/WebGL|THREE|shader|GL_INVALID/i.test(m.text()))failures.push(m.text());});
  try{
    await page.goto(url+'/?scene=campus-tour&style=storybook&car=paper-dart',{waitUntil:'load'});
    await page.locator('[data-campus-style="storybook"]').waitFor({timeout:60000});
    await page.getByRole('button',{name:'自动导览',exact:true}).click({timeout:60000});
    await page.waitForFunction(()=>/自动导览 · 故事视角/.test(document.querySelector('.campus-tour-heading')?.innerText??''),undefined,{timeout:60000});
    await page.getByRole('button',{name:'暂停 · P',exact:true}).click({timeout:60000});
    await page.getByRole('button',{name:'全图',exact:true}).click({timeout:60000});
    await page.getByRole('button',{name:'继续 · P',exact:true}).click({timeout:60000});
    await page.getByRole('button',{name:'重播纸艺展开',exact:true}).click({timeout:60000});
    await page.getByRole('button',{name:'退出 · Esc',exact:true}).click({timeout:60000});
    await page.locator('.screen-tracks').waitFor({timeout:60000});
    assert(!new URL(page.url()).searchParams.has('style'),'exit removes style');
    await page.goto(url+'/?scene=campus-tour&style=invalid',{waitUntil:'load'});
    await page.locator('[data-campus-style="classic"]').waitFor({timeout:60000});
    assert.deepEqual(failures,[]);
    report.storybook={status:'passed',checks:['storybook deep link','auto / pause / overview / resume','visual replay','exit URL cleanup','invalid style fallback']};
  }catch(e){errors.push('Storybook smoke: '+String(e));report.storybook={status:'failed',error:String(e),failures};}
  finally{await context.close();}
}
async function checkCampusTour(url){
  const context=await browser.newContext({viewport,deviceScaleFactor:1});
  const page=await context.newPage(),failures=[];
  page.on('pageerror',e=>failures.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&/WebGL|THREE|shader|GL_INVALID/i.test(m.text()))failures.push(m.text());});
  try{
    await page.goto(url+'/?scene=campus-tour&car=paper-dart',{waitUntil:'load'});
    await page.locator('.campus-tour-ui').waitFor({timeout:60000});
    await page.getByRole('button',{name:'全图',exact:true}).click({timeout:60000});
    await page.screenshot({path:resolve(out,'campus-m4-overview.png'),timeout:60000});
    await page.getByRole('button',{name:'自由驾驶 · C',exact:true}).click({timeout:60000});
    await page.keyboard.down('w');
    await page.waitForFunction(()=>/D · [1-9]/.test(document.querySelector('.campus-tour-heading')?.innerText??''),undefined,{timeout:60000});
    await page.keyboard.up('w');
    await page.screenshot({path:resolve(out,'campus-m4-drive.png'),timeout:60000});
    await page.getByRole('button',{name:'校园生活 开',exact:true}).click({timeout:60000});
    await page.getByRole('button',{name:'校园生活 关',exact:true}).click({timeout:60000});
    await page.getByRole('button',{name:'重置车辆',exact:true}).click({timeout:60000});
    await page.getByRole('button',{name:'自动导览',exact:true}).click({timeout:60000});
    await page.waitForFunction(()=>/自动导览 · 故事视角/.test(document.querySelector('.campus-tour-heading')?.innerText??''),undefined,{timeout:60000});
    await page.getByRole('button',{name:'暂停 · P',exact:true}).click({timeout:60000});
    await page.waitForFunction(()=>/自动导览暂停/.test(document.querySelector('.campus-tour-heading')?.innerText??''),undefined,{timeout:60000});
    await page.getByRole('button',{name:'继续 · P',exact:true}).click({timeout:60000});
    await page.screenshot({path:resolve(out,'campus-m5-story.png'),timeout:60000});
    await page.getByRole('button',{name:'追尾 · V',exact:true}).click({timeout:60000});
    await page.waitForFunction(()=>/自动导览 · 追尾/.test(document.querySelector('.campus-tour-heading')?.innerText??''),undefined,{timeout:60000});
    await page.keyboard.down('w');
    await page.waitForFunction(()=>/D · [0-9]/.test(document.querySelector('.campus-tour-heading')?.innerText??''),undefined,{timeout:60000});
    await page.keyboard.up('w');
    await page.getByRole('button',{name:'退出 · Esc',exact:true}).click({timeout:60000});
    await page.locator('.screen-tracks').waitFor({timeout:60000});
    assert(!failures.length,failures.join('; '));
    report.campus={status:'passed',screenshots:['campus-m4-overview.png','campus-m4-drive.png','campus-m5-story.png']};
  }catch(e){errors.push('Campus tour smoke: '+String(e));report.campus={status:'failed',error:String(e)};}
  finally{await context.close();}
}
try {
  const oldUrl = await serve(baseline,4174);
  const newUrl = await serve(root,4175);
  browser = await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  report.browserVersion = browser.version();
  await checkCampusTour(newUrl);
  await checkStorybook(newUrl);
  await checkInterface(newUrl);
  for (const scenario of scenarios) {
    for (const quality of qualities) {
      await run(oldUrl,'before',scenario,quality);
      await run(newUrl,'after',scenario,quality);
    }
  }
  for(const after of report.runs.filter(r=>r.version==='after')) {
    const before = report.runs.find(r=>r.version==='before'&&r.scenario.track===after.scenario.track&&r.quality===after.quality);
    if(!before) continue;
    if(before.environment.layout!==after.environment.layout || Math.abs(before.environment.trackLength-after.environment.trackLength)>1e-5) {
      errors.push(after.id+': baseline/candidate route mismatch');
      continue;
    }
    after.delta = { cpuP95Ms: after.cpu.p95-before.cpu.p95, cadenceP95Ms: after.cadence.p95-before.cadence.p95,
      gpuP95Ms: before.gpu&&after.gpu ? after.gpu.p95-before.gpu.p95 : null,
      triangleP95:after.triangles.p95-before.triangles.p95,drawCallP95:after.drawCalls.p95-before.drawCalls.p95,
      biomeTriangleP95:after.biomeTriangles&&before.biomeTriangles?after.biomeTriangles.p95-before.biomeTriangles.p95:null };
    if(after.quality==='medium' && after.cpu.p95>Math.max(before.cpu.p95*1.3,before.cpu.p95+3))
      warnings.push(after.id+': CPU p95 exceeded provisional +30% / +3 ms warning');
    if(after.quality==='medium' && after.gpu&&before.gpu && after.gpu.p95>Math.max(before.gpu.p95*1.3,before.gpu.p95+8))
      warnings.push(after.id+': GPU p95 exceeded provisional +30% / +8 ms warning');
    if(after.quality==='medium' && after.cadence.p95>Math.max(before.cadence.p95*1.3,before.cadence.p95+8))
      warnings.push(after.id+': rAF p95 exceeded provisional +30% / +8 ms warning');
  }
  if(report.runs.length!==scenarios.length*qualities.length*2) errors.push('Incomplete scenario matrix');
} catch(e) { errors.push(String(e)); }
finally {
  if(browser) await browser.close();
  for(const child of servers) child.kill();
  for(const path of temporary) await rm(path,{force:true});
  const lines = ['# Paper Racer render regression','',
    'Baseline: '+report.baseline+' / candidate: '+report.candidate,
    'Viewport: 960×540, DPR 1; Chromium '+(report.browserVersion??'unavailable')+' / '+report.host.cpu,
    'Fixed pose route, seed 42, '+frames+' measured frames after '+warmup+' warmup frames per scenario.',
    'CPU is game-frame wall time including GL submission (not isolated CPU utilization). rAF is observed cadence; GPU timer query only when available. SwiftShader is a software-rendering smoke benchmark, not hardware FPS acceptance.','',
    '| Version / scene / quality | CPU median / p95 ms | rAF median / p95 ms | GPU median / p95 ms | CPU p95 delta ms | Calls / triangles p95 | Geometry / textures | Screenshot |',
    '|---|---:|---:|---:|---:|---:|---:|---|'];
  for(const r of report.runs) lines.push('| '+r.id+' | '+round(r.cpu.median)+' / '+round(r.cpu.p95)+' | '+round(r.cadence.median)+' / '+round(r.cadence.p95)+' | '+round(r.gpu?.median)+' / '+round(r.gpu?.p95)+' | '+round(r.delta?.cpuP95Ms)+' | '+r.drawCalls.p95+' / '+r.triangles.p95+' | '+r.resources.geometries+' / '+r.resources.textures+' | ['+r.screenshot+']('+r.screenshot+') |');
  lines.push('','## Campus tour smoke check',report.campus?.status??'not run',...(report.campus?.screenshots??[]).map(p=>'- ['+p+']('+p+')'));
  lines.push('','## Interface smoke check',report.ui?.status??'not run',...(report.ui?.screenshots??[]).map(p=>'- ['+p+']('+p+')'),'','## Regression warnings',...(warnings.length?warnings.map(x=>'- '+x):['None']),'','## Errors',...(errors.length?errors.map(x=>'- '+x):['None']),'','Raw per-frame samples, GPU availability, environment and restart counts are in report.json.');
  await writeFile(resolve(out,'report.json'),JSON.stringify(report,null,2));
  await writeFile(resolve(out,'report.md'),lines.join('\n')+'\n');
  console.log(lines.join('\n'));
  if(process.env.GITHUB_STEP_SUMMARY) { const {appendFile}=await import('node:fs/promises'); await appendFile(process.env.GITHUB_STEP_SUMMARY,lines.join('\n')+'\n'); }
  if(errors.length) process.exitCode=1;
}
