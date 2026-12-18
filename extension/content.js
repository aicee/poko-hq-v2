(() => {
  if(globalThis.__pokoV2) return;
  globalThis.__pokoV2=true;
  let current=null,host=null,generation=0;
  let position=null, minimized=false;
  function place(){
    if(!host || !position)return;
    const x=Math.max(8,Math.min(position.x,innerWidth-host.offsetWidth-8));
    const y=Math.max(8,Math.min(position.y,innerHeight-host.offsetHeight-8));
    Object.assign(host.style,{left:x+'px',top:y+'px',right:'auto',bottom:'auto'});
  }
  const sizeObserver=new ResizeObserver(place);
  addEventListener('resize',place);
  function movable(root,bar){
    const grip=root.querySelector('header');
    const toggle=root.querySelector('.toggle');
    const panel=root.querySelector('section');
    function compact(){
      panel.classList.toggle('mini',minimized);
      toggle.title=minimized?'Expand Poko':'Minimize Poko';
      toggle.setAttribute('aria-label',toggle.title);
      toggle.setAttribute('aria-expanded',String(!minimized));
      place();
    }
    toggle.onclick=()=>{minimized=!minimized;compact();};
    compact();
    let drag=null;
    grip.onpointerdown=e=>{
      if(e.button!==0 || !e.isPrimary)return;
      const box=bar.getBoundingClientRect();
      drag={dx:e.clientX-box.left,dy:e.clientY-box.top,id:e.pointerId};
      grip.setPointerCapture(e.pointerId);
    };
    grip.onpointermove=e=>{
      if(drag?.id!==e.pointerId || host!==bar)return;
      position={x:e.clientX-drag.dx,y:e.clientY-drag.dy};
      place();
    };
    grip.onlostpointercapture=()=>{drag=null;};
    grip.onkeydown=e=>{
      const step={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[e.key];
      if(!Array.isArray(step))return;
      e.preventDefault();e.stopPropagation();
      const box=bar.getBoundingClientRect();
      position={x:box.left+step[0],y:box.top+step[1]};
      place();
    };
    sizeObserver.observe(bar);
  }
  const send=async message=>{const result=await chrome.runtime.sendMessage(message);if(!result?.ok)throw Error(result?.error||'Local storage unavailable.');return result;};
  async function sync(force=false) {
    const id=pokoTicket(location.href);
    if(!force&&id===current&&(id===null||host?.isConnected))return;
    current=id;const version=++generation;sizeObserver.disconnect();host?.remove();host=null;if(!id)return;
    host=document.createElement('div');host.id='poko-hq-v2-bar';
    const root=host.attachShadow({mode:'open'});
    root.innerHTML=`<style>
      :host{all:initial;position:fixed;bottom:16px;right:16px;z-index:2147483647;width:max-content;max-width:calc(100vw - 16px)}
      section{
        --cream:#f6f1e8;--paper:#e7ded2;--ink:#34312e;--line:#c6b8a7;--brown:#8d7869;
        display:flex;flex-wrap:wrap;align-items:center;gap:5px;box-sizing:border-box;
        background:var(--paper);color:var(--ink);padding:6px 8px 8px;border:1px solid var(--line);
        border-radius:7px;box-shadow:3px 3px 0 #c6b8a7,0 6px 16px #453a2e1f;
        font:13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;
        max-width:min(320px,100vw - 16px);max-height:calc(100vh - 16px);overflow:auto
      }
      header,.actions,.queue{display:flex;gap:7px;align-items:center}
      header{touch-action:none;user-select:none;cursor:grab;padding:3px 0;flex:1 1 82px;min-width:82px}
      header:active{cursor:grabbing}
      .mark{display:grid;place-items:center;flex:none;width:18px;height:19px;background:#b8c4a0;border:2px solid #6e805f;border-radius:3px;color:#576a49;font:17px/1 Arial;box-shadow:2px 2px 0 #d1d7bd}
      strong{font-size:16px;letter-spacing:-.65px;white-space:nowrap}
      strong small{font-size:9px;color:#546546;letter-spacing:0;margin-left:2px}
      .ticket{display:none;color:#665a50;font:11px "SFMono-Regular",Consolas,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      button{font:550 12px/1.35 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;border:1px solid #796557;border-radius:4px;padding:6px 6px;cursor:pointer;background:var(--brown);color:white;box-shadow:2px 2px 0 #c5cdb3}
      button:enabled:hover{background:#796557}
      button:enabled:active{box-shadow:none;transform:translate(1px,1px)}
      button:disabled{cursor:default;background:#dce3cb;color:#46563e;border-color:#a0ac8d;box-shadow:none}
      .secondary,.toggle{background:#fffaf0;color:#526044;border-color:#b1b79c;box-shadow:2px 2px 0 #d1d7bd}
      .secondary:enabled:hover,.toggle:enabled:hover{background:#edf0e0}
      .toggle{display:inline-grid;place-items:center;box-sizing:border-box;flex:none;width:26px;height:26px;padding:0}
      .toggle[aria-expanded="true"] .vertical{display:none}
      :focus-visible{outline:2px solid #647b51;outline-offset:1px}
      .review{width:min(300px,100vw - 16px);padding:7px 9px 9px}
      .review .ticket{display:block}
      .review .body{order:2;width:100%;min-width:0;max-height:55vh;overflow:auto;background:var(--cream);border:1px solid var(--line);border-radius:5px;padding:9px;box-sizing:border-box}
      label,dt{display:block;font-size:12px;font-weight:600;margin:0 0 3px}
      dl{margin:7px 0 10px;padding:7px 9px;background:var(--paper);border-left:3px solid var(--brown);border-radius:3px}
      dt:not(:first-child){margin-top:6px}
      dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.5}
      ${pokoTranslation.style}
      textarea{box-sizing:border-box;width:100%;height:68px;background:#fffdf6;color:var(--ink);border:1px solid var(--line);border-radius:3px;box-shadow:inset 1px 1px 0 #ece7d8;padding:7px;font:inherit;line-height:1.5;resize:vertical}
      .actions{margin-bottom:4px}.queue,.actions{flex-wrap:wrap}
      .actions+div{margin-top:10px}
      p{order:3;width:100%;margin:0;overflow-wrap:anywhere}
      .mini{width:auto;padding:5px 7px}.mini .body,.mini p,.mini .ticket,p:empty,[hidden]{display:none}
    </style><section aria-label="Poko HQ v2"><header tabindex="0" title="Drag to move or use arrow keys"><span class="mark" aria-hidden="true">▣</span><strong>poko<small>HQ</small></strong><span class="ticket"></span></header><div class="body queue"></div><button type="button" class="toggle">
      <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
        <rect x="1" y="5" width="10" height="2"/>
        <rect class="vertical" x="5" y="1" width="2" height="10"/>
      </svg>
    </button><p role="status" aria-live="polite"></p></section>`;
    root.querySelector('.ticket').textContent=id;
    root.querySelector('header').title='Drag to move or use arrow keys · '+id;
    const body=root.querySelector('.body'),status=root.querySelector('[role=status]');
    const active=()=>version===generation&&pokoTicket(location.href)===id;
    const button=(text,action)=>{const el=document.createElement('button');el.type='button';el.textContent=text;el.onclick=e=>{if(e.isTrusted&&active())action(el);};return el;};
    function showQueue(queued=false,completed=false) {
      body.replaceChildren();
      const add=button(completed?'Completed':queued?'Queued ✓':'Add to queue',async el=>{
        el.disabled=true;el.textContent='Adding…';
        try{await send({type:'add',id});if(active()){el.textContent='Queued ✓';status.textContent='Saved locally.';}}
        catch{if(active()){el.disabled=false;el.textContent='Retry add';status.textContent='Could not save. Try again.';}}
      });add.disabled=queued;
      const view=button('View HQ',()=>send({type:'open'}).catch(()=>{status.textContent='Could not open Poko HQ. Try the extension icon.';}));view.className='secondary';body.append(add,view);
    }
    function showReview(review,rejected) {
      body.classList.remove('queue');
      root.querySelector('section').classList.add('review');
      body.replaceChildren();
      const label=document.createElement('label');label.htmlFor='poko-draft';label.textContent='Draft';
      const draft=document.createElement('textarea');draft.id='poko-draft';draft.readOnly=true;draft.value=review.suggestedCustomerReply;
      const translate=pokoTranslation.heading(label,draft,async text=>{
        if(!active()||rejected)return false;
        const fresh=await send({type:'status',id});
        return active()&&!fresh.rejected&&fresh.review?.reviewId===review.reviewId&&
          fresh.review.ticketId===id&&fresh.review.suggestedCustomerReply.replace(/\r\n?/g,'\n')===text;
      },message=>{if(active())status.textContent=message;});
      if(rejected)translate.row.querySelector('button').disabled=true;
      const dl=document.createElement('dl');
      for(const [title,value] of [['Confidence in reply',review.confidenceInReply],['Basis for confidence',review.whyConfidentOrNot]]){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=title;dd.textContent=value;dl.append(dt,dd);}
      const actions=document.createElement('div');actions.className='actions';
      const insert=button('Insert draft',async el=>{
        el.disabled=true;
        try {
          const fresh=await send({type:'authorizeInsert',id,reviewId:review.reviewId});
          if(!active())return;
          // Fail closed: only one visible, explicitly ticket-bound reply textarea.
          const candidates=[...document.querySelectorAll('textarea[data-poko-reply-composer]')].filter(c=>c.dataset.pokoTicketId===id&&c.getClientRects().length&&!c.disabled&&!c.readOnly);
          const composer=candidates.length===1?candidates[0]:null;
          if(!composer)throw Error('Matching reply composer unavailable. Select and copy the draft above manually.');
          if(composer.value!=='')throw Error('Reply composer already contains text. Nothing was overwritten. Select and copy the draft above manually.');
          if(!active()||!composer.isConnected||composer.dataset.pokoTicketId!==pokoTicket(location.href))return;
          Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(composer,fresh.review.suggestedCustomerReply);
          composer.dispatchEvent(new Event('input',{bubbles:true}));
          status.textContent='Draft inserted. Nothing sent; review it in the composer.';
        }catch(error){if(active())status.textContent=error.message;}
        finally{if(active())el.disabled=false;}
      });
      const panel=document.createElement('div');panel.hidden=true;
      const feedbackLabel=document.createElement('label');feedbackLabel.htmlFor='poko-feedback';feedbackLabel.textContent='Feedback for Poko-chan';
      const feedback=document.createElement('textarea');feedback.id='poko-feedback';feedback.maxLength=20000;
      const save=button('Save feedback',async el=>{
        el.disabled=true;
        try{await send({type:'reject',id,reviewId:review.reviewId,feedback:feedback.value});if(active())status.textContent='Draft rejected. Feedback saved locally.';}
        catch(error){if(active())status.textContent=error.message;}
        finally{if(active())el.disabled=false;}
      });
      panel.append(feedbackLabel,feedback,save);
      const reject=button('Reject draft',()=>{panel.hidden=false;feedback.focus();});reject.className='secondary';
      insert.disabled=rejected;reject.disabled=rejected;
      if(rejected)status.textContent='Draft rejected. Feedback saved locally.';
      actions.append(insert,reject);body.append(dl,translate.row,draft,actions,panel);
    }
    showQueue();document.documentElement.append(host);movable(root,host);
    try{const result=await send({type:'status',id});if(!active())return;if(result.review)showReview(result.review,result.rejected);else if(!body.querySelector('button')?.disabled)showQueue(result.queued,result.completed);}
    catch{if(active())status.textContent='Local queue unavailable. Try again.';}
  }
  setInterval(()=>sync(),250);addEventListener('popstate',()=>sync());addEventListener('pageshow',()=>sync());
  chrome.storage.onChanged.addListener(()=>sync(true));sync();
})();
