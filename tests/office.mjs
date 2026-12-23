import { chromium } from 'playwright';
import {mkdtemp,readFile,writeFile,cp,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const root=path.resolve(import.meta.dirname,'..');
const out=path.join(root,'test-output');
const temp=await mkdtemp(path.join(tmpdir(),'poko-office-'));
const ext=path.join(temp,'extension');
let context;
try {
  await mkdir(out,{recursive:true});
  await cp(path.join(root,'extension'),ext,{recursive:true});
  for (const asset of ['office-art.js','office.js']) {
    assert.equal(await readFile(path.join(root,'helper-queue',asset),'utf8'),await readFile(path.join(ext,asset),'utf8'));
  }
  context=await chromium.launchPersistentContext(path.join(temp,'profile'),{headless:true,timezoneId:'Asia/Manila',reducedMotion:'reduce',executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),args:[`--disable-extensions-except=${ext}`,`--load-extension=${ext}`]});
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(4500);
  await page.setViewportSize({width:1500,height:900});
  await page.clock.setFixedTime(new Date('2026-12-17T11:59:00+08:00'));
  await page.goto(new URL('queue.html',worker.url()).href);
  const checkGreeting=async(period)=>{
    const panel=page.locator('.greeting');
    const heading=panel.getByRole('heading',{name:'Good '+period+'!'});
    await heading.waitFor();
    const bounds=await panel.boundingBox();
    const text=await heading.boundingBox();
    const sky=await panel.locator('.sky').boundingBox();
    const bottom=sky?sky.y+sky.height:text.y+text.height;
    assert(Math.abs(text.x+text.width/2-bounds.x-bounds.width/2)<1);
    assert(Math.abs((text.y+bottom)/2-bounds.y-bounds.height/2)<1,'Center text and illustration together');
    if(sky)assert(text.y+text.height<sky.y && text.y+text.height/2<bounds.y+bounds.height/2);
    assert.equal(await panel.locator('.night').isVisible(),period==='evening' && bounds.width>0 && page.viewportSize().width>700);
    assert.equal(await page.locator('.desk-label').count(),0);
    assert.equal(await page.locator('#heading').textContent(),'Inbox');
    assert.deepEqual(await page.locator('#inbox .head span').allTextContents(),['TICKET ID','SENTIMENT','STATUS','']);
  };
  await checkGreeting('morning');
  const canvas=page.locator('canvas.office');
  const snapshot=()=>canvas.evaluate(el=>el.toDataURL());
  await page.getByRole('button',{name:'Play office animation'}).waitFor();
  const a=await snapshot();
  assert(a.length>2000);
  await page.waitForTimeout(700);
  assert.equal(await snapshot(),a);
  await page.screenshot({path:path.join(out,'office-dashboard.png'),fullPage:true});
  for(const [time,period] of [['17T12:00','afternoon'],['17T18:00','evening'],['18T00:00','evening'],['18T05:00','morning']]){
    await page.clock.setFixedTime(new Date('2026-12-'+time+':00+08:00'));
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await checkGreeting(period);
    assert.equal((await snapshot())!==a,period==='evening','Paused office follows local time');
    assert.match(await page.locator('.page-heading time').innerText(),new RegExp('December '+time.slice(0,2)));
  }
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.waitForFunction(f=>document.querySelector('canvas').toDataURL()!==f,a);
  await page.getByRole('button',{name:'Pause office animation'}).click();
  const paused=await snapshot();
  await page.waitForTimeout(800);
  assert.equal(await snapshot(),paused);
  await page.getByRole('button',{name:'Play office animation'}).click();
  await page.waitForFunction(f=>document.querySelector('canvas').toDataURL()!==f,paused);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(f=>document.querySelector('canvas').toDataURL()===f,a);
  const w=(await canvas.boundingBox()).width;
  await page.getByRole('button',{name:'Enlarge office'}).click();
  assert((await canvas.boundingBox()).width>w);
  await page.getByRole('button',{name:'Restore office'}).click();
  await page.getByRole('button',{name:'Collapse office'}).click();
  assert.equal(await canvas.isVisible(),false);
  await page.getByRole('button',{name:'Show office'}).click();
  assert(await canvas.isVisible());
  await page.setViewportSize({width:390,height:820});
  const box=await canvas.boundingBox();
  assert(box.width<=390&&box.width>300&&Math.abs(box.height/box.width-.35)<.01);
  await checkGreeting('morning');
  assert(await page.locator('#see-all').isVisible());
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:path.join(out,'office-mobile.png'),fullPage:true});
  const frames=await page.evaluate(async()=>{
    const {createOffice,duration}=await import('./office-art.js');
    const buffer=document.createElement('canvas');
    const draw=createOffice(buffer);
    const frames=[];
    for(let i=0;i<duration*12/1000;i++){
      draw(i*1000/12);
      frames.push(buffer.toDataURL().split(',')[1]);
    }
    return frames;
  });
  assert.equal(frames[0],a.split(',')[1]);
  assert.equal(frames.length,52*12);
  assert(new Set(frames.slice(0,20*12)).size>120);
  assert(new Set(frames.slice(20*12)).size>200);
  assert.deepEqual(errors,[]);
  if(process.env.POKO_EXPORT_ART==='1'){
    const pngs=frames.map(s=>Buffer.from(s,'base64'));
    const encode=(name,selected,opts)=>execFileSync('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','12','-vcodec','png','-i','pipe:0',...opts,path.join(out,name)],{input:Buffer.concat(selected)});
    encode('office-samples.png',[0,38,70,100,144,158,185,209].map(i=>pngs[i]),['-vf','scale=960:336:flags=neighbor,tile=2x4:padding=4:color=white','-frames:v','1']);
    encode('office-extra.png',[24.75,26.3,28.6,30.2,31.8,33.25,34.75,43.5].map(t=>pngs[Math.round(t*12)]),['-vf','scale=800:280:flags=neighbor,tile=2x4:padding=4:color=white','-frames:v','1']);
    encode('office.png',[pngs[0]],['-vf','scale=1280:448:flags=neighbor','-frames:v','1']);
    encode('poko-office.gif',pngs,['-filter_complex','[0:v]scale=960:336:flags=neighbor,split[f][p];[p]palettegen=stats_mode=full[pal];[f][pal]paletteuse=dither=none:diff_mode=rectangle','-loop','0']);
  }
  console.log('PASS: localized greeting, date rollover, centered greeting with text raised above the sky icon, Inbox and STATUS labels, reduced motion, resume, pause, expand, restore, collapse, mobile fit, '+frames.length+' frames / '+new Set(frames).size+' distinct.');
} finally {
  await context?.close();
  await rm(temp,{recursive:true,force:true});
}
