import assert from 'node:assert/strict';
import {join} from 'node:path';
import {readFile,writeFile} from 'node:fs/promises';

export async function checkSettings({queue,page,worker,cli,temp,output,passed}){
  const path=join(temp,'PLAYBOOK.md');
  const button=name=>queue.getByRole('button',{name,exact:true});
  const settings=queue.getByRole('link',{name:'Settings',exact:true});
  const status=text=>queue.locator('#book-state').filter({hasText:text}).waitFor({timeout:6500});
  const toggle=queue.getByRole('switch',{name:'Auto-apply'});
  const editor=queue.getByRole('textbox',{name:'Separate rules with --- on its own line'});
  const release=t=>cli(['release',t.id,t.token]);
  const show=async text=>queue.locator('#book-rules').getByText(text,{exact:true}).waitFor({timeout:6500});
  await queue.setViewportSize({width:1240,height:800});
  await settings.click();
  await status('Always applied');
  await queue.getByText('No saved rules yet').waitFor();

  assert.equal(await toggle.count(),0);
  assert.equal(await queue.locator('#inbox').isVisible(),false);
  const standing=queue.locator('#book-standing');
  await standing.getByText('Most of the time',{exact:true}).waitFor();
  assert.doesNotMatch(await queue.locator('#settings').innerText(),/always on|copilot check always|before every authorized/i);
  const title=await standing.getByRole('heading').innerText();
  const steps=await standing.locator('li').allTextContents();
  assert.equal(title,'When to use Helper Copilot');
  assert.equal(steps.length,4);
  const original=await readFile(path,'utf8');
  for(const copy of [title,...steps])assert(original.includes(copy));
  assert(original.endsWith('## Approved rules\n'));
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
  await button('Edit rules').click();
  await editor.fill('Unapproved change');
  await button('Cancel').click();
  await button('Edit rules').click();
  assert.equal(await editor.inputValue(),'');
  const rule='Keep fictional replies brief.';
  const literal='Keep this example together.\n\nTreat <img src="mock"> as literal text.';
  const spaced=rule+'\n\n---\n\n'+literal;
  await editor.fill(spaced);
  await button('Approve & save').click();
  await show(rule);
  assert.deepEqual(await queue.locator('#book-rules li').allTextContents(),[rule,literal]);
  assert.equal(await queue.locator('#book-rules img').count(),0);
  assert.equal(await queue.locator('#book-count').innerText(),'1 standing · 2 saved');
  assert.equal(await queue.locator('#book-rules li').nth(1).innerText(),literal);
  assert(!(await readFile(path,'utf8')).includes('Unapproved change'));
  await queue.reload();
  await status('Always applied');
  await show(rule);
  await button('Edit rules').click();
  assert.equal(await editor.inputValue(),spaced);
  await button('Cancel').click();
  assert((await readFile(path,'utf8')).includes(spaced));
  passed.push('Settings keeps multiple paragraphs together and separates rules with a standalone divider');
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
  await button('Edit rules').click();
  await editor.fill('An unsaved change');
  const external='Use plain language.';
  await writeFile(path,(await readFile(path,'utf8')).replace(rule,external));
  const newest=cli(['claim']).ticket;
  assert.deepEqual(newest.playbook,{rules:[external,literal]});
  release(newest);
  await queue.getByText(/The saved file changed/).waitFor({timeout:6500});
  assert(await button('Approve & save').isDisabled());
  assert.equal(await editor.inputValue(),'An unsaved change');
  await button('Cancel').click();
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
  await button('Edit rules').click();
  await editor.fill('Use plain language.\n---\nAlways write in English.');
  await button('Approve & save').click();
  await show('Always write in English.');
  await queue.getByRole('link',{name:'Overview'}).click();
  await queue.locator('#overview').waitFor();
  assert.equal(await queue.locator('#settings').isVisible(),false);
  passed.push('Playbook persists, reads fresh rules, protects unsaved work, fits mobile and stays isolated from Helper');
}
