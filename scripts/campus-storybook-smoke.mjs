import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const port=4175,url='http://127.0.0.1:'+port;
const server=spawn(process.execPath,[resolve('node_modules/vite/bin/vite.js'),'preview','--host','127.0.0.1','--port',String(port),'--strictPort'],{stdio:'inherit'});
let browser;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
try{
  let ready=false;
  for(let i=0;i<80;i++){try{ready=(await fetch(url)).ok;if(ready)break;}catch{}await delay(250);}
  assert(ready,'preview did not start');
  browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const failures=[];
  async function pageFor(reduced=false,viewport={width:960,height:540}){
    const context=await browser.newContext({viewport,deviceScaleFactor:1});
    await context.addInitScript(({reduced})=>{localStorage.setItem('paper-racer:shadow-quality:v1','low');localStorage.setItem('paper-racer:reduced-motion:v1',String(reduced));},{reduced});
    const page=await context.newPage();page.setDefaultTimeout(60000);
    page.on('pageerror',e=>failures.push(e.message));
    page.on('console',m=>{if(m.type()==='error'&&/WebGL|THREE|shader|GL_INVALID/i.test(m.text()))failures.push(m.text());});
    return {context,page};
  }
  const deep=url+'/?scene=campus-tour&style=storybook&debug=storybook&car=paper-dart';
  const button=(page,name)=>page.getByRole('button',{name,exact:true});
  const panel='[data-campus-style="storybook"]';
  const read=page=>page.locator(panel).evaluate(el=>JSON.parse(el.dataset.storybookState));
  const wait=(page,kind)=>page.waitForFunction(kind=>{
    const s=document.querySelector('[data-campus-style="storybook"]')?.dataset.storybookState;if(!s)return false;
    const d=JSON.parse(s);
    if(kind==='preview')return d.overview&&d.cards>0&&d.tiles===d.flat+d.open+d.unfolding;
    if(kind==='mixed')return !d.overview&&d.flat>0&&d.unfolding>0&&d.cards>0;
    if(kind==='open')return !d.overview&&d.flat>0&&d.open>0&&d.cards>0;
    if(kind==='reduced')return !d.overview&&d.flat>0&&d.open>0&&d.unfolding===0&&d.cards>0;
    return false;
  },kind,{timeout:60000,polling:50});
  {
    const {context,page}=await pageFor();
    await page.goto(deep);await wait(page,'preview');const initial=await read(page);
    const map=page.locator('.campus-tour-map canvas');await map.waitFor();
    assert.equal(await map.evaluate(el=>el.width),560);assert.equal(await map.evaluate(el=>getComputedStyle(el).pointerEvents),'none');
    assert(await map.evaluate(el=>{const ctx=el.getContext('2d');const alpha=ctx.getImageData(0,0,1,1).data[3];return alpha<200;}),'map is translucent');
    await button(page,'收起地图').click();assert(!await map.isVisible());await button(page,'展开地图').click();assert(await map.isVisible());
    assert.equal(initial.open,0);assert.equal(initial.unfolding,0);assert(initial.flat>0);
    await button(page,'自动导览').click();await wait(page,'mixed');const mixed=await read(page);
    assert(mixed.visibleCells>0&&mixed.detailCells<=mixed.visibleCells);await button(page,'地标镜头 开').click();await button(page,'地标镜头 关').click();
    assert(mixed.tiles<initial.tiles&&mixed.cards<initial.cards,'only local geometry is emitted');
    await wait(page,'open');await button(page,'天气 / 四季').click();
    await page.getByLabel('天气',{exact:true}).selectOption('rain');await page.getByLabel('季节',{exact:true}).selectOption('autumn');await page.getByLabel('时段',{exact:true}).selectOption('night');
    assert.equal(await page.locator(panel).getAttribute('data-weather'),'rain');assert.equal(await page.locator(panel).getAttribute('data-season'),'autumn');assert.equal(await page.locator(panel).getAttribute('data-time'),'night');assert.equal(new URL(page.url()).searchParams.get('season'),'autumn');
    await button(page,'完成').click();await wait(page,'open');
    await button(page,'摄影模式').click();await button(page,'光照：暖昼').click();await button(page,'退出摄影 · Esc').click();assert.equal(await page.locator(panel).getAttribute('data-time'),'night');
    await button(page,'继续 · P').click();await wait(page,'open');await button(page,'暂停 · P').click();
    await page.waitForFunction(()=>/自动导览暂停/.test(document.querySelector('.campus-tour-heading')?.innerText??''),undefined,{timeout:60000});
    await delay(300);const before=await read(page);await delay(350);const paused=await read(page);
    assert.deepEqual([before.flat,before.unfolding,before.open],[paused.flat,paused.unfolding,paused.open]);
    await button(page,'全图').click();await wait(page,'preview');const preview=await read(page);
    assert.deepEqual([preview.flat,preview.unfolding,preview.open],[paused.flat,paused.unfolding,paused.open]);
    await button(page,'继续 · P').click();await wait(page,'open');
    const back=await read(page);assert(back.flat>0&&back.tiles<preview.tiles,'preview must not contaminate history');
    await button(page,'1× 导览').click();await button(page,'2× 导览').click();await button(page,'3× 导览').waitFor();
    await button(page,'重播纸艺展开').click();await wait(page,'mixed');
    await button(page,'校园生活 开').click();await button(page,'校园生活 关').click();
    await button(page,'退出 · Esc').click();await page.locator('.screen-tracks').waitFor();
    assert(!new URL(page.url()).searchParams.has('style'));assert(!new URL(page.url()).searchParams.has('weather'));assert(!new URL(page.url()).searchParams.has('season'));assert(!new URL(page.url()).searchParams.has('time'));
    await page.setViewportSize({width:390,height:844});
    await page.getByRole('button',{name:/珠海校区（导览）/}).click();
    await page.locator('.screen-campus-style').waitFor();
    const choices=page.locator('.campus-style-choice');assert.equal(await choices.count(),2);
    await choices.filter({hasText:'立体折纸故事书'}).click();await button(page,'开始导览').click();
    await page.locator(panel).waitFor();assert.equal(new URL(page.url()).searchParams.get('style'),'storybook');
    for(const selector of ['.campus-tour-actions','.campus-tour-map','.campus-story-card']){const box=await page.locator(selector).boundingBox();assert(box&&box.x>=-1&&box.y>=-1&&box.x+box.width<=391&&box.y+box.height<=845,selector+' outside viewport');}
    await context.close();
  }
  {
    const {context,page}=await pageFor(true);
    await page.goto(deep);await wait(page,'preview');await button(page,'自动导览').click();await wait(page,'reduced');
    await page.goto(url+'/?scene=campus-tour&style=invalid&weather=fog&season=winter&time=dawn');const classic=page.locator('[data-campus-style="classic"]');await classic.waitFor();assert.equal(await classic.getAttribute('data-weather'),'fog');assert.equal(await classic.getAttribute('data-season'),'winter');assert.equal(await classic.getAttribute('data-time'),'dawn');
    await page.goto(url+'/?scene=campus-tour');await page.locator('[data-campus-style="classic"]').waitFor();
    await context.close();
  }
  assert.deepEqual(failures,[]);
  console.log('Storybook smoke passed: real WebGL scene, mixed local reveal, pause, preview isolation, resume, 3x, replay, actor toggle, mobile selector, reduced motion, invalid and legacy links.');
}finally{if(browser)await browser.close();server.kill();}
