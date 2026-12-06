import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const url='http://127.0.0.1:4176',out=resolve(process.env.CAMPUS_PERF_OUT||'campus-performance-results');
const server=spawn(process.execPath,[resolve('node_modules/vite/bin/vite.js'),'preview','--host','127.0.0.1','--port','4176','--strictPort'],{stdio:'inherit'});
const results=[],failures=[];let browser;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const quantile=(xs,q)=>{const a=[...xs].sort((a,b)=>a-b);return a[Math.floor((a.length-1)*q)];};
const summarize=(samples,key)=>({median:quantile(samples.map(s=>s[key]),.5),p95:quantile(samples.map(s=>s[key]),.95)});
async function collect(page){
  return page.evaluate(()=>new Promise((resolve,reject)=>{
    const samples=[],el=document.querySelector('.campus-tour-ui');let last=-1,previous=performance.now(),warm=0;
    const deadline=previous+90000;
    function step(now){
      if(now>deadline){reject(new Error('Timed out collecting distinct rendered frames'));return;}
      const raw=el?.dataset.performance;if(raw){const d=JSON.parse(raw);if(d.frame!==last){last=d.frame;const cadence=now-previous;previous=now;if(warm++>=10)samples.push({...d,cadence});}}
      if(samples.length>=20){resolve(samples);return;}requestAnimationFrame(step);
    }requestAnimationFrame(step);
  }));
}
try{
  let ready=false;for(let i=0;i<100;i++){try{ready=(await fetch(url)).ok;if(ready)break;}catch{}await delay(250);}assert(ready,'preview did not start');
  browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  for(const scenario of [
    {style:'classic',quality:'low',width:960,height:540},
    {style:'classic',quality:'medium',width:960,height:540},
    {style:'classic',quality:'high',width:960,height:540},
    {style:'storybook',quality:'low',width:960,height:540},
    {style:'storybook',quality:'medium',width:960,height:540},
    {style:'storybook',quality:'high',width:960,height:540},
    {style:'storybook',quality:'medium',width:390,height:844,weather:'rain',season:'autumn',time:'night'},
    {style:'storybook',quality:'low',width:844,height:390,weather:'fog',season:'winter',time:'dawn'}
  ]){
    const context=await browser.newContext({viewport:{width:scenario.width,height:scenario.height},deviceScaleFactor:1});
    try{
      await context.addInitScript(({quality})=>{localStorage.setItem('paper-racer:shadow-quality:v1',quality);localStorage.setItem('paper-racer:reduced-motion:v1','false');},{quality:scenario.quality});
      const page=await context.newPage();page.setDefaultTimeout(90000);
      page.on('pageerror',e=>failures.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/WebGL|THREE|shader|GL_INVALID/i.test(m.text()))failures.push(m.text());});
      const params=new URLSearchParams({scene:'campus-tour',style:scenario.style,debug:'performance',weather:scenario.weather??'clear',season:scenario.season??'summer',time:scenario.time??'day'});
      await page.goto(url+'/?'+params);const el=page.locator('.campus-tour-ui');await el.waitFor();
      await page.getByRole('button',{name:'自动导览',exact:true}).click();
      await page.waitForFunction(()=>{const p=document.querySelector('.campus-tour-ui');const d=p?.dataset.performance;if(!d)return false;const s=JSON.parse(d);return s.view==='drive'&&(!p.dataset.storybookState||JSON.parse(p.dataset.storybookState).open>0);});
      await page.getByRole('button',{name:'暂停 · P',exact:true}).click();
      await page.waitForFunction(()=>/自动导览暂停/.test(document.querySelector('.campus-tour-heading')?.innerText??''));
      const samples=await collect(page);
      assert(samples.every(s=>s.quality===scenario.quality&&s.calls>0&&s.triangles>0&&Number.isFinite(s.ms)));
      assert(samples.every(s=>s.lens===(scenario.quality!=='low')),'miniature lens quality mismatch');
      const row={...scenario,submissionMs:summarize(samples,'ms'),cadenceMs:summarize(samples,'cadence'),drawCalls:summarize(samples,'calls'),triangles:summarize(samples,'triangles'),resources:{geometries:samples.at(-1).geometries,textures:samples.at(-1).textures},lens:samples.at(-1).lens,samples};
      if(scenario.style==='storybook'){
        const state=JSON.parse(await el.getAttribute('data-storybook-state'));assert(state.flat>0&&state.open>0&&state.detailCells<=state.visibleCells);row.storybook=state;
      }
      for(const selector of ['.campus-tour-actions','.campus-tour-map','.campus-story-card']){
        const b=await page.locator(selector).boundingBox();assert(b&&b.x>=-1&&b.y>=-1&&b.x+b.width<=scenario.width+1&&b.y+b.height<=scenario.height+1,selector+' outside viewport '+JSON.stringify(scenario));
      }
      results.push(row);console.log('CAMPUS_PERF '+JSON.stringify({...row,samples:undefined}));
      await page.getByRole('button',{name:'退出 · Esc',exact:true}).click();await page.locator('.screen-tracks').waitFor();
    }finally{await context.close();}
  }
  assert.deepEqual(failures,[]);
}finally{
  await mkdir(out,{recursive:true});await writeFile(resolve(out,'report.json'),JSON.stringify({method:'SwiftShader, actual WebGL scene, 10 warmup + 20 distinct rendered frames per paused automatic tour, ms is campus render preparation/submission, cadence is observed browser frame interval, not hardware FPS',results,failures},null,2));
  if(browser)await browser.close();server.kill();
}
