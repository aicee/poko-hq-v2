import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:chromium.executablePath()})
try{
const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
p.setDefaultTimeout(2500)
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
await p.goto(new URL('index.html',import.meta.url).href)
p.on('dialog',d=>d.accept())
for(const i of [1,2,3,4,5,6]){
 await p.keyboard.press(String(i))
 await p.waitForTimeout(300)
 assert.equal(await p.locator('#queue li.row').count(),8)
 assert.equal(new URL(p.url()).searchParams.get('v'),String(i))
 await p.screenshot({path:'/private/tmp/poko'+i+'.png'})
 for(const width of [390,768,1024,1440]){
  await p.setViewportSize({width,height:900})
  console.log(i,width,await p.evaluate(()=>document.documentElement.scrollWidth))
  if(width===390)await p.screenshot({path:'/private/tmp/poko'+i+'m.png'})
 }
 await p.click('#office-motion')
 assert.match(await p.getAttribute('#office-motion','aria-label'),/Pause/)
 await p.click('#office-motion')
 await p.click('#fold')
 assert(await p.isHidden('canvas'))
 await p.click('#large')
 assert(await p.isVisible('canvas'))
 await p.click('#large')
 if(i>1){
  await p.click('#totals button:nth-child(2)')
  assert.equal(await p.locator('#queue li.row').count(),3)
  await p.click('#totals button')
 }
 if(i===5){
  await p.click('#pager button:last-child')
  assert.match(await p.innerText('#queue .row:visible'),/workspace/)
  await p.click('#pager button:first-child')
 }
 if(i===6){
  await p.locator('input[type=search]').pressSequentially('subscription')
  assert.equal(await p.locator('#queue li.row').count(),1)
  await p.fill('input[type=search]','')
 }
 await p.click('.ticket-details-trigger')
 await p.waitForSelector('#ticket-details[open]')
 assert.match(await p.innerText('#detail-issue'),/receipt/)
 await p.keyboard.press('Escape')
 await p.click('#see-all')
 await p.waitForSelector('.table-toolbar')
 await p.fill('input[type=search]','xyz')
 assert.equal(await p.locator('#queue li.row').count(),0)
 await p.click('a.nav-item[href="#overview"]')
 await p.waitForSelector('#overview')
}
await p.click('#clear')
await p.waitForSelector('#status')
await p.keyboard.press('ArrowRight')
await p.waitForSelector('body[data-view=desktop]')
await p.click('.proto-picker-item:text("Split")')
await p.reload()
await p.waitForSelector('body[data-view=split]')
assert.deepEqual(errors,[])
}finally{await browser.close()}
