import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import path from 'node:path';

// Preserve only the observed structural cues. No message history or customer records.
const marker='insert Draft here Poko-chan';
const markup=`<!doctype html><meta charset="utf-8"><title>Fictional Helper editor</title>
<style>
  body{margin:48px;background:#f7f8fa;color:#334155;font:15px system-ui}
  main{width: min(62vw,780px)}
  header{font-size:20px;font-weight:600;margin-bottom:18px}
  .card{border:1px solid #becbd9;border-radius:9px;background:white;padding:16px}
  .row{display:flex;align-items:center;gap:12px}
  .end{margin-left:auto}
  button{padding:9px 12px;background:white;color:#285675;border:1px solid #bdccdb;border-radius:6px}
  .tiptap{min-height:130px;margin:16px 0;padding:16px 0;border-block:1px solid #e0e5ec;outline:none}
  .tiptap p{margin:0;min-height:1.5em;line-height:1.5;white-space:pre-wrap}
  footer{font-size:13px;margin-top:16px;color:#507048}
</style>
<main>
  <header data-testid="conversation-header">Fictional ticket · Reply editor test</header>
  <div data-testid="message-thread-panel" style="min-height:10px"></div>
  <div data-testid="conversation-composer" data-state="open">
    <div class="card">
      <div class="row">
        <span data-testid="reply-recipients">To · Fictional recipient</span>
        <button type="button" aria-label="Edit recipients">Edit</button>
        <button type="button" class="end" aria-label="Fold reply box">Fold</button>
      </div>
      <div>
        <div aria-label="Conversation editor"><div class="grow"><div aria-expanded="false" id="mount"></div></div></div>
        <div class="row"><button class="end" aria-label="Send &amp; mark waiting on customer">Send &amp; mark waiting on customer</button></div>
      </div>
    </div>
  </div>
  <footer id="status">Sent 0 · No status changes</footer>
</main>
<script>
  window.sendCount=0;
  window.actions=[];
  document.addEventListener('click',e=>{
    const button=e.target.closest('main button');
    if(button)window.actions.push(button.getAttribute('aria-label'));
    if(button?.getAttribute('aria-label').startsWith('Send'))window.sendCount++;
  });
  document.addEventListener('submit',e=>{e.preventDefault();window.actions.push('submit');});
  document.addEventListener('keydown',e=>{if(e.key==='Enter')window.actions.push('enter');});
  window.inputCount=0;
  document.querySelector('#mount').addEventListener('input',()=>window.inputCount++);
</script>`;

async function editorBundle(){
  if(!process.env.POKO_TIPTAP_MODULES)return null;
  const root=path.resolve(process.env.POKO_TIPTAP_MODULES,'..');
  const {build}=createRequire(path.join(root,'fixture.cjs'))('esbuild');
  const {outputFiles}=await build({bundle:true,write:false,platform:'browser',stdin:{resolveDir:root,contents:`
    import {Editor} from '@tiptap/core';
    import StarterKit from '@tiptap/starter-kit';
    window.fixtureEditor=new Editor({
      element:document.querySelector('#mount'),extensions:[StarterKit],content:'<p></p>',
      onUpdate:({editor})=>{window.modelChange=editor.getJSON();}
    });
  `}});
  return outputFiles[0].text;
}

export async function checkComposer({page,worker,fixtureOrigin,report,verifyRating,pressReview,expectText,passed,output}){
  const js=await editorBundle();
  const url=fixtureOrigin+'/all?id=FICTION-202&fixture=reply';
  await page.route(url,route=>route.fulfill({contentType:'text/html',body:markup}));
  const target=page.locator('#mount .tiptap');
  const ready=async(text='')=>{
    await page.goto(url);
    if(js)await page.addScriptTag({content:js});
    await page.evaluate(value=>{
      if(window.fixtureEditor){
        const p={type:'paragraph'};
        if(value)p.content=[{type:'text',text:value}];
        window.fixtureEditor.commands.setContent({type:'doc',content:[p]},{emitUpdate:false});
      }else{
        const root=document.querySelector('#mount');
        root.innerHTML='<div class="tiptap ProseMirror" role="textbox" contenteditable="true" translate="no" tabindex="0"><p><br class="ProseMirror-trailingBreak"></p></div>';
        if(value)root.querySelector('p').textContent=value;
      }
      if(!value)document.querySelector('button[aria-label^="Send"]').disabled=true;
      window.modelChange=null;
    },text);
    await verifyRating(report);
    assert.equal(await target.textContent(),text);
  };
  async function untouched(value){
    assert.equal(await target.textContent(),value);
    assert.deepEqual(await page.evaluate(()=>[window.actions,window.sendCount,window.inputCount,window.modelChange]),[[],0,0,null]);
  }
  for(const initial of [marker,'']){
    await ready(initial);
    await untouched(initial);
    await pressReview('Insert');
    await expectText('Draft inserted. Nothing sent.');
    assert.equal((await target.locator('p').allTextContents()).join('\n'),report.draft);
    if(js){
      // Check Tiptap's transaction and persisted model, not just the browser's displayed DOM.
      const state=await page.evaluate(()=>[window.fixtureEditor.getJSON(),window.modelChange]);
      for(const doc of state){
        assert(doc,'Editor did not publish an update');
        assert.equal(doc.content.map(p=>(p.content||[]).map(t=>t.text||'').join('')).join('\n'),report.draft);
      }
    }
    assert.deepEqual(await page.evaluate(()=>[window.actions,window.sendCount,window.inputCount]),[[],0,1]);
    if(initial)await page.screenshot({path:path.join(output,'helper-insert.png')});
    await pressReview('Insert');
    await expectText('Nothing was overwritten');
    assert.equal(await page.evaluate(()=>window.inputCount),1);
  }
  passed.push((js?'Tiptap transaction and editor model':'Helper composer replica')+' receive multi-paragraph draft through Insert, empty and exact marker only, no Send or duplicate');
  for(const text of ['Already writing a reply',marker+' ',marker+' extra',marker.toLowerCase(),' ']){
    await ready(text);
    await pressReview('Insert');
    await expectText('Nothing was overwritten');
    await untouched(text);
  }
  passed.push('Non-marker replies, whitespace, near matches and partial markers stay untouched');
  for(const mode of ['internal','note-button','no-recipients','wrong-ticket','wrong-header','duplicate','folded']){
    await ready(marker);
    await page.evaluate(which=>{
      const box=document.querySelector('[data-testid="conversation-composer"]');
      if(which==='internal')box.dataset.mode='internal-note';
      if(which==='note-button')box.querySelector('[aria-label^="Send"]').setAttribute('aria-label','Add internal note');
      if(which==='no-recipients')box.querySelector('[data-testid="reply-recipients"]').remove();
      if(which==='wrong-ticket')box.dataset.ticketId='FICTION-101';
      if(which==='wrong-header')document.querySelector('header').dataset.conversationId='FICTION-101';
      if(which==='duplicate')box.append(box.querySelector('.tiptap').cloneNode(true));
      if(which==='folded')box.dataset.state='closed';
    },mode);
    await pressReview('Insert');
    await expectText('Could not verify the reply box');
    await untouched(marker);
  }
  passed.push('Note mode, non-send controls, missing recipients, conflicting ticket IDs, duplicate fields and folded composers fail closed');

  await worker.evaluate(()=>{
    globalThis.initialMessaging=chrome.runtime.sendNativeMessage;
    chrome.runtime.sendNativeMessage=async(host,msg)=>{
      if(msg.type==='authorizeInsert')await new Promise(r=>setTimeout(r,300));
      return globalThis.initialMessaging(host,msg);
    };
  });
  try{
    await ready();
    await pressReview('Insert');
    await page.evaluate(()=>{
      const text='I started writing during verification.';
      if(window.fixtureEditor)window.fixtureEditor.commands.setContent('<p>'+text+'</p>',{emitUpdate:false});
      else document.querySelector('#mount p').textContent=text;
    });
    await expectText('Nothing was overwritten');
    await untouched('I started writing during verification.');
    await ready(marker);
    await pressReview('Insert');
    await target.evaluate(editor=>editor.replaceWith(editor.cloneNode(true)));
    await expectText('Could not verify the reply box');
    await untouched(marker);
    passed.push('Late typing is preserved and a remounted editor is never filled by a pending Insert');
    await ready(marker);
    await pressReview('Insert');
    await page.evaluate(()=>document.querySelector('[data-testid="conversation-composer"]').dataset.mode='note');
    await expectText('Could not verify the reply box');
    await untouched(marker);
    await ready(marker);
    await pressReview('Insert');
    await page.evaluate(()=>history.pushState({},'', '/mine?id=FICTION-101'));
    await page.waitForTimeout(450);
    await untouched(marker);
    await page.getByRole('button',{name:'Ready for review',exact:true}).waitFor();
    await pressReview('Insert');
    await expectText('Could not verify the reply box');
    await untouched(marker);
  }finally{
    await worker.evaluate(()=>{chrome.runtime.sendNativeMessage=globalThis.initialMessaging;});
  }
  passed.push('Late note change and same-tab ticket switch block both the pending and reused editor');
  await page.unroute(url);
}
