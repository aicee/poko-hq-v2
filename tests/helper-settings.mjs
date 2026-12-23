import assert from 'node:assert/strict';
import {join} from 'node:path';
import {readFile,writeFile} from 'node:fs/promises';

export async function checkSettings({queue,page,worker,cli,temp,output,passed}){
  const path=join(temp,'PLAYBOOK.md');
  const button=name=>queue.getByRole('button',{name,exact:true});
  const settings=queue.getByRole('link',{name:'Settings',exact:true});
  const status=text=>queue.locator('#book-state').filter({hasText:text}).waitFor({timeout:6500});
  const toggle=queue.getByRole('switch',{name:'Auto-apply'});
  const release=t=>cli(['release',t.id,t.token]);
  const show=async text=>queue.locator('#book-rules').getByText(text,{exact:true}).waitFor({timeout:6500});
  await queue.setViewportSize({width:1240,height:800});
  await settings.click();
  await status('Always applied');
  await queue.getByText('No additional rules yet').waitFor();

  assert.equal(await toggle.count(),0);
  assert.equal(await queue.locator('#inbox').isVisible(),false);
  const standing=queue.getByRole('region',{name:'Playbook rules'}).locator('#book-standing');
  await standing.getByRole('heading').waitFor();
  assert.equal(await standing.locator('.status-badge').count(),0);
  assert.doesNotMatch(await queue.locator('#settings').innerText(),/always on|copilot check always|before every authorized/i);
  assert.equal(await standing.getByRole('heading').innerText(),'When to use Helper Copilot');
  const title='1. When to use Helper Copilot';
  const steps=(await standing.locator('li').allTextContents()).map((text,i)=>'1.'+(i+1)+' '+text);
  assert.equal(steps.length,4);
  const original=await readFile(path,'utf8');
  for(const copy of [title,...steps])assert(original.includes(copy));
  assert(original.includes('## Approved rules\n\n### '+title));
  assert(original.endsWith(steps[3]+'\n'));
  assert.equal(await standing.locator('button,textarea,input').count(),0);
  assert.match(steps[0],/most drafts and revisions when it can help/);
  assert.match(steps[0],/already clear from the ticket.*wording-only revision/);
  assert.equal(await queue.locator('#book-path').innerText(),path);
  assert.match(steps[1],/supporting documents or evidence/);
  assert.match(steps[2],/Verify Copilot.*approved sources/);
  assert.match(steps[2],/need Copilot.*unavailable/);
  assert.match(steps[3],/Aicee’s warm, natural, concise support voice/);
  assert.doesNotMatch(steps.join(' '),/Give the AI a turn/);
  await queue.screenshot({path:join(output,'settings-empty.png')});
  assert.equal(await button('Edit rules').count(),0);
  assert.equal(await queue.locator('#settings textarea').count(),0);
  const rule='Keep fictional replies brief.';
  const literal='Keep this example together.\n\nTreat <img src="mock"> as literal text.';
  const spaced='1. '+rule+'\n\n2. '+literal;
  await writeFile(path,original+'\n'+spaced+'\n');
  await show(rule);
  assert.deepEqual(await queue.locator('#book-rules li').allTextContents(),[rule,literal]);
  assert(await queue.getByRole('heading',{name:'Saved rules',exact:true}).isVisible());
  assert.equal(await queue.locator('#book-rules img').count(),0);
  assert.equal(await queue.locator('#book-count').innerText(),'1 standing · 2 saved');
  assert.equal(await queue.locator('#book-rules li').nth(1).innerText(),literal);
  await queue.reload();
  await status('Always applied');
  await show(rule);
  assert((await readFile(path,'utf8')).includes(spaced));
  passed.push('Settings keeps multiple paragraphs together within each numbered rule');
  await page.bringToFront();
  // Return from the composer-only replica to the offline ticket fixture.
  await page.reload();
  await page.getByRole('button',{name:'Add to queue',exact:true}).click();
  await page.getByRole('button',{name:'Queued ✓',exact:true}).waitFor();
  for(let i=0;i<2;i++){
    const claim=cli(['claim']).ticket;
    assert.deepEqual(claim.playbook.rules,[rule,literal]);
    assert.deepEqual(claim.standingRule,{title,steps});
    assert.equal(await page.getByText(title).count(),0);
    release(claim);
  }
  await queue.bringToFront();
  await queue.screenshot({path:join(output,'settings.png')});
  await queue.setViewportSize({width:320,height:850});
  assert(await queue.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert(await queue.locator('#book-rules li').evaluateAll(items=>items.every(item=>getComputedStyle(item,'::before').flexShrink==='0')));
  await queue.screenshot({path:join(output,'settings-mobile.png'),fullPage:true});
  const external='Use plain language.';
  await writeFile(path,(await readFile(path,'utf8')).replace(rule,external));
  const newest=cli(['claim']).ticket;
  assert.deepEqual(newest.playbook,{rules:[external,literal]});
  release(newest);
  await show(external);
  // An ordinary Helper content script must be unable to request or update the settings.
  assert.equal(await worker.evaluate(()=>typeof handle),'function');
  for (const type of ['playbook','savePlaybook','setPlaybookMode','decideSuggestion']){
    assert.equal(await worker.evaluate(async type=>{
      try{
        await handle({type,id:'FICTION-101'},{id:chrome.runtime.id,url:'https://helper-pocket.vercel.app/mine?id=FICTION-101',
          frameId:0,tab:{url:'https://helper-pocket.vercel.app/mine?id=FICTION-101'}});
        return true;
      }catch{return false;}
    },type),false);
  }
  assert(!JSON.stringify(await worker.evaluate(()=>chrome.storage.local.get(null))).includes(rule));
  assert.equal(await page.getByRole('textbox',{name:'Reply composer'}).inputValue(),'');
  assert.equal(await page.evaluate(()=>window.sendCount),0);
  await writeFile(path,original+'\n1. Use plain language.\n2. Always write in English.\n');
  await show('Always write in English.');
  await queue.getByRole('link',{name:'Overview'}).click();
  await queue.locator('#overview').waitFor();
  assert.equal(await queue.locator('#settings').isVisible(),false);
  passed.push('Read-only Playbook reflects file changes, fits mobile and stays isolated from Helper');
}
