(() => {
  if(globalThis.__pokoV2) return;
  globalThis.__pokoV2=true;
  let current=null,host=null,generation=0;
  let position=null,minimized=false,timer=null,refreshTicket=null;
  let daybook;
  watchTheme(enabled=>{
    daybook=enabled;
    if(host)applyTheme();
  });
  function applyTheme(){
    host.style.visibility=daybook===undefined?'hidden':'visible';
    host.toggleAttribute('data-daybook',!!daybook);
    host.shadowRoot.querySelector('.rating').classList.toggle('daybook',!!daybook);
  }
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
  function reviewPanel(container,id,active,refresh){
    // Keep drafts and feedback in a closed component. Only static markup goes through HTML.
    const panel=container.attachShadow({mode:'closed'});
    panel.innerHTML=`<style>
      *{box-sizing:border-box}
      [hidden],#message:empty{display:none!important}
      article{padding:10px;border:1px solid var(--line);border-radius:5px;
        background:#fffaf0;color:var(--ink);font-size:12px;line-height:1.45}
      label,dt{font-weight:600;display:block}
      dl,dd{margin:0}
      .score{display:flex;align-items:center;justify-content:space-between;
        border-bottom:1px dashed #d8cfbc;padding-bottom:7px;margin-bottom:7px}
      #level{display:flex;gap:5px;align-items:center;font-weight:600;border-radius:3px;
        color:#5a534b;background:#eee7db;padding:2px 7px}
      #level::before{content:"";width:5px;height:5px;background:currentColor}
      #level[data-level=High]{color:#465e35;background:#e0ebd0}
      #level[data-level=Medium]{color:#805327;background:#f5e5c7}
      #level[data-level=Low]{color:#884838;background:#f2dad0}
      #reason,#message{white-space:pre-wrap;overflow-wrap:anywhere;color:#554e44;user-select:text}
      #message{margin-top:8px}
      textarea{display:block;width:100%;margin:4px 0 9px;resize:vertical;font:inherit;
        line-height:1.5;border:1px solid #c6b8a7;background:#fffdf7;border-radius:3px;color:#37352f;
        box-shadow:inset 1px 1px 0 #eee5d4;padding:7px;user-select:text}
      #copy{margin-top:10px;border-top:1px dashed #d8cfbc;padding-top:8px}
      ${pokoTranslation.style}
      #draft{height:clamp(82px,16vh,132px)}
      #feedback{height:70px}
      #actions{display:flex;gap:6px;margin:10px 0 2px;flex-wrap:wrap}
      #complete{flex:1 0 auto}
      button{flex:1;min-height:31px;border-radius:4px;padding:5px 9px;cursor:pointer;
        font:inherit;font-weight:600;border:1px solid #51633e;box-shadow:2px 2px #d1d7bd;
        background:#60754e;color:#fffdf3}
      @media (hover:hover) and (pointer:fine) { button:enabled:hover{background:#51633e} }
      #reject,#cancel{background:#f9f3e7;color:#775243;border-color:#c6ad97}
      @media (hover:hover) and (pointer:fine) { #reject:hover,#cancel:hover{background:#efe2d2} }
      button:disabled{cursor:default;opacity:.58}
      #insert:disabled{background:#e6e4d8;border-color:#ccc7b7;color:#676456;box-shadow:none;opacity:1}
      :focus-visible{outline:2px solid #647b51;outline-offset:1px}
      #feedback-box{border-top:1px dashed #d8cfbc;margin-top:10px;padding-top:8px}
      #save{margin-right:6px}
      :host(.daybook) article{border-radius:10px;background:#fffdf6;padding:14px;font-size:13px}
      :host(.daybook) #draft,:host(.daybook) #feedback{font-size:14px;line-height:1.55}
      :host(.daybook) #draft{height:clamp(120px,19vh,184px)}
      :host(.daybook) .score{padding-bottom:10px;margin-bottom:10px;border-bottom-style:solid}
      :host(.daybook) #copy,:host(.daybook) #feedback-box{margin-top:14px;padding-top:12px;border-top-style:solid}
      :host(.daybook) #actions{gap:8px}
      :host(.daybook) article #actions{margin-top:14px}
      :host(.daybook) #complete{background:transparent;color:#45583b;border-color:#a4b093}
      :host(.daybook) #reject{background:transparent;color:#8b422e;border-color:#d3ada0}
      :host(.daybook) .draft-heading .translate{width:44px}
      @media (hover:hover) and (pointer:fine){
        :host(.daybook) #complete:enabled:hover{background:#e6ebd9}
        :host(.daybook) #reject:enabled:hover{background:#f6e1d6}
      }
      :host(.daybook) button,:host(.daybook) .draft-heading .translate{border-radius:22px;box-shadow:none;min-height:44px}
      :host(.daybook) .draft-heading select,:host(.daybook) textarea{border-radius:8px;box-shadow:none}
    </style>
    <article>
      <dl><div class="score"><dt>Confidence</dt><dd id="level"></dd></div>
      <div><dt id="reason-title">Basis for confidence</dt><dd id="reason"></dd></div></dl>
      <div id="copy"><label for="draft">Draft</label><textarea id="draft" readonly spellcheck="false"></textarea></div>
      <div id="actions">
        <button type="button" id="insert">Insert</button>
        <button type="button" id="reject" aria-controls="feedback-box" aria-expanded="false">Reject</button>
        <button type="button" id="complete" title="Mark this ticket complete in Poko HQ only">Mark as Complete</button>
      </div>
      <div id="feedback-box" hidden>
        <label for="feedback">Feedback for Poko-chan</label>
        <textarea id="feedback" maxlength="2000" spellcheck="false" placeholder="What should change? Your comment will be saved in Feedback History."></textarea>
        <button type="button" id="save">Save feedback</button><button type="button" id="cancel">Cancel</button>
      </div>
      <div id="message" role="status"></div>
    </article>`;
    const el=name=>panel.getElementById(name);
    let current=null,working=false;
    const draft=el('draft');
    const translate=pokoTranslation.heading(panel.querySelector('label[for=draft]'),draft,async text=>{
      const before=current;
      if(!active()||working||before?.state!==1||!before.review)return false;
      const fresh=await send({type:'status',id});
      return active()&&!working&&current===before&&fresh.id===id&&fresh.state===1&&
        fresh.revision===before.revision&&fresh.review?.reviewId===before.review.reviewId&&
        fresh.review.draft.replace(/\r\n?/g,'\n')===text;
    },notify);
    draft.before(translate.row);
    function feedbackMode(open){
      el('feedback-box').hidden=!open;
      el('reject').setAttribute('aria-expanded',String(open));
      el('actions').hidden=open;
      el('message').textContent='';
      if(open){el('feedback').focus();container.scrollTop=container.scrollHeight;}
    }
    function on(name,action){
      el(name).onclick=event=>{
        if(!event.isTrusted||!active()||working)return;
        if(current?.state===1)action();
      };
    }
    function notify(text){
      el('message').textContent=text;
      container.scrollTop=container.scrollHeight;
    }
    async function act(type){
      const snapshot=current;
      const {revision,review}=snapshot;
      const editor=type==='authorizeInsert'?pokoReply.replyEditor(id):null;
      const feedback=el('feedback').value;
      if(type==='reject'&&!feedback.trim()){notify('Add feedback before saving.');el('feedback').focus();return;}
      working=true;
      for(const node of panel.querySelectorAll('button'))node.disabled=true;
      el('feedback').readOnly=true;
      try{
        const message={type,id,revision,reviewId:review?.reviewId};
        if(type==='reject')message.feedback=feedback;
        const result=await send(message);
        if(!active()||snapshot!==current||result.id!==id)return;
        if(type==='authorizeInsert'){
          if(result.revision!==revision||result.reviewId!==review.reviewId||result.draft!==review.draft)throw Error();
          try{
            await pokoReply.insert(editor,id,result.draft);
            if(active()&&snapshot===current)notify('Draft inserted. Nothing sent.');
          }catch(error){if(active()&&snapshot===current)notify(error.message);}
        }else{
          await refresh();
        }
      }catch{
        if(active()&&snapshot===current){
          notify(type==='authorizeInsert'?'Could not verify this draft. Nothing inserted.':'Could not save. Check the review and try again.');
          await refresh();
        }
      }finally{
        working=false;
        el('feedback').readOnly=false;
        for(const node of panel.querySelectorAll('button'))node.disabled=false;
        el('insert').disabled=!current?.review;
      }
    }
    // Keep typing in the local feedback form separate from page keyboard shortcuts.
    for(const type of ['keydown','keypress','keyup','input','paste']){
      panel.addEventListener(type,event=>event.stopPropagation());
    }
    el('feedback').oninput=()=>{el('message').textContent='';};
    on('insert',()=>{if(current.review)act('authorizeInsert');});
    on('reject',()=>feedbackMode(true));
    on('complete',()=>act('completeTicket'));
    on('cancel',()=>{el('feedback').value='';feedbackMode(false);el('reject').focus();});
    on('save',()=>act('reject'));
    return result=>{
      const next=result?.state===1||result?.rating?result:null;
      // Polling and window focus must not erase an open feedback form.
      if(current&&next&&current.revision===next.revision&&current.state===next.state&&
          current.review?.reviewId===next.review?.reviewId&&current.rating?.reason===next.rating?.reason&&
          current.rating?.confidence===next.rating?.confidence)return;
      current=next;
      container.hidden=!next;
      feedbackMode(false);
      el('feedback').value='';
      el('draft').value=next?.review?.draft??'';
      translate.update();
      el('copy').hidden=!next?.review;
      el('level').textContent=next?.rating?.confidence??'Not rated';
      el('level').dataset.level=el('level').textContent;
      const noDraft=next?.state===1&&!next.review;
      el('reason-title').textContent=noDraft?'What I did and why there’s no draft':'Basis for confidence';
      el('reason').textContent=next?.rating?.reason??(noDraft?'This earlier review didn’t record why no reply was drafted.':'No confidence assessment was saved with this review.');
      el('insert').disabled=working||!next?.review;
      el('actions').hidden=next?.state!==1;
      el('complete').disabled=working;
      container.scrollTop=0;
    };
  }
  function ticketSubject(header){
    const tab=document.title.trim()
      .replace(/\s+[|·–—-]\s+[^\s@]+@[^\s@]+$/,'')
      .replace(/(?:^|\s+[|·–—-]\s+)(?:HeyPocket|Helper(?: Pocket)?)$/i,'').trim();
    if(!header)return tab;
    const heading=header.querySelector('[data-testid="conversation-subject"],[data-testid="conversation-title"],[data-testid="ticket-subject"],[data-testid="ticket-title"]')
      ||header.querySelector('h1,h2,[role="heading"]');
    // Read the subject line only. The next line contains category metadata.
    const text=(heading||header).innerText.trim().split('\n')[0].trim();
    if(!text)return tab;
    const prefix=text.replace(/(?:…|\.{3})$/,'');
    if(!prefix)return tab;
    if(prefix===text)return text;
    const title=heading?.title||header.querySelector('[title].truncate,[title][class*="line-clamp"]')?.title;
    for(const full of [title,tab]){
      if(full?.startsWith(prefix)&&full.length>prefix.length)return full;
    }
    return text;
  }
  let subject='',previousSubject='',lastHeader,lastTab;
  function readSubject(){
    const header=document.querySelector('[data-testid="conversation-header"]');
    const value=ticketSubject(header);
    // Different conversations can share a subject. Only ignore the unchanged old view.
    if(value===previousSubject&&(header?header===lastHeader:document.title===lastTab))return '';
    lastHeader=header;
    lastTab=document.title;
    if(value)previousSubject='';
    return value;
  }
  function sync() {
    const id=pokoTicket(location.href);
    pokoReply.routeChanged(id);
    // Helper can change the URL before replacing the previous ticket's heading.
    if(id!==current)previousSubject=id&&current?subject:'';
    const next=id?readSubject():'';
    if(next!==subject){
      subject=next;
      if(id&&id===current&&subject)refreshTicket?.();
    }
    if(id===current&&(id===null||host?.isConnected))return;
    clearTimeout(timer);
    refreshTicket=null;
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
      @media (hover:hover) and (pointer:fine) { button:enabled:hover{background:#796557} }
      button:enabled:active{box-shadow:none;transform:translate(1px,1px)}
      button:disabled{cursor:default;background:#dce3cb;color:#46563e;border-color:#a0ac8d;box-shadow:none}
      .secondary,.toggle{background:transparent;color:#526044;border:0;box-shadow:none}
      @media (hover:hover) and (pointer:fine) { .secondary:enabled:hover,.toggle:enabled:hover{background:#edf0e0} }
      .toggle{display:inline-grid;place-items:center;box-sizing:border-box;flex:none;width:26px;height:26px;padding:0}
      .toggle[aria-expanded="true"] .vertical{display:none}
      :focus-visible{outline:2px solid #343432;outline-offset:1px}
      p{order:3;width:100%;margin:0;overflow-wrap:anywhere}
      section:where(:has(.rating:not([hidden]))):not(.mini){width:min(320px,100vw - 16px)}
      .rating{order:2;flex-basis:100%;min-width:0;margin-top:3px;max-height:min(70vh,100vh - 102px);overflow:auto;overscroll-behavior:contain}
      @media(max-width:350px){
        section{column-gap:4px;padding-inline:6px}
        .queue{gap:4px}
        .queue button{font-size:11px;padding-inline:4px}
      }
      :host([data-daybook]) section{
        --paper:#fcfaf4;--line:#dfddcf;--brown:#526943;--target:40px;
        max-width:min(376px,100vw - 16px);padding:10px;gap:8px;border:0;
        border-radius:19px;box-shadow:0 0 0 1px #3533201a,0 2px 4px #2927140a,0 8px 24px #2927141a;
        -webkit-font-smoothing:antialiased;font-variant-numeric:tabular-nums
      }
      :host([data-daybook]) section:not(.mini){width:min(376px,100vw - 16px)}
      :host([data-daybook]) header{flex:1 0 auto;min-width:0;min-height:var(--target);padding:0 6px;gap:8px}
      :host([data-daybook]) .mark{box-shadow:none;width:16px;height:16px;font-size:15px;pointer-events:none}
      :host([data-daybook]) .queue{gap:8px}
      :host([data-daybook]) button{
        box-shadow:none;border:0;border-radius:9px;min-height:var(--target);font-weight:600;
        transition:background-color 150ms ease-out,transform 150ms ease-out
      }
      :host([data-daybook]) .queue button{padding:0 10px;font-size:12px}
      :host([data-daybook]) .queue button:first-child{width:116px;padding-inline:4px}
      :host([data-daybook]) .mini{gap:12px}
      :host([data-daybook]) .toggle:focus-visible{outline:2px solid #686963;outline-offset:-3px}
      :host([data-daybook]) .queue button:enabled:first-child{box-shadow:inset 0 1px 0 #ffffff26,0 1px 2px #25321c26}
      :host([data-daybook]) .queue .secondary{font-weight:500}
      :host([data-daybook]) .toggle{width:var(--target);color:#676c60}
      @media (hover:hover) and (pointer:fine) {
        :host([data-daybook]) .queue button:enabled:first-child:hover{background:#405431}
        :host([data-daybook]) .secondary:hover,:host([data-daybook]) .toggle:hover{background:#eceee4}
      }
      :host([data-daybook]) button:enabled:active{transform:scale(.97)}
      @media(prefers-reduced-motion:reduce){
        :host([data-daybook]) button:enabled{transition:none;transform:none}
      }
      @media(pointer:coarse){
        :host([data-daybook]) section{--target:44px}
        :host([data-daybook]) .queue .secondary{padding-inline:6px}
      }
      @media(max-width:382px){
        :host([data-daybook]) section:not(.mini) strong{display:none}
        :host([data-daybook]) .queue button{padding-inline:6px}
      }
      @media(max-width:330px){
        :host([data-daybook]) section:not(.mini),:host([data-daybook]) .queue{column-gap:4px}
      }
      :host([data-daybook]) p{border-top:1px solid var(--line);padding:8px 7px 3px;font-size:12px;color:#526044}
      :host([data-daybook]) p.error{color:#8b422e}
      :host([data-daybook]) p.error::before{
        content:"!";display:inline-grid;place-items:center;width:15px;height:15px;margin-right:6px;
        border-radius:50%;background:#f5e2d7;font-size:11px;font-weight:700;pointer-events:none
      }
      .mini .rating{display:none}
      .mini{width:auto;padding:5px 7px}.mini .body,.mini p,.mini .ticket,p:empty,[hidden]{display:none}
    </style><section aria-label="Poko HQ v2"><header tabindex="0" title="Drag to move or use arrow keys"><span class="mark" aria-hidden="true">▣</span><strong>poko<small>HQ</small></strong><span class="ticket"></span></header><div class="body queue"></div><button type="button" class="toggle">
      <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
        <rect x="1" y="5" width="10" height="2"/>
        <rect class="vertical" x="5" y="1" width="2" height="10"/>
      </svg>
    </button><div class="rating" aria-live="polite" hidden></div><p role="status" aria-live="polite"></p></section>`;
    applyTheme();
    root.querySelector('.ticket').textContent=id;
    root.querySelector('header').title='Drag to move or use arrow keys · '+id;
    const body=root.querySelector('.body'),status=root.querySelector('[role=status]');
    function setStatus(message,error=false){
      status.classList.toggle('error',error);
      status.textContent=message;
    }
    const active=()=>version===generation&&pokoTicket(location.href)===id;
    const button=(text,action)=>{const el=document.createElement('button');el.type='button';el.textContent=text;el.onclick=e=>{if(e.isTrusted&&active())action(el);};return el;};
    const showReview=reviewPanel(root.querySelector('.rating'),id,active,refresh);
    let request=0,adding=false;
    const add=button('Add to queue',async el=>{
      adding=true;
      ++request;
      el.disabled=true;
      el.textContent='Adding…';
      try{
        subject=readSubject();
        await send({type:'add',id,subject});
        if(!active())return;
        el.textContent='Queued ✓';
        setStatus('Saved locally.');
        adding=false;
        await refresh();
      }catch{
        if(!active())return;
        adding=false;
        el.disabled=false;
        el.textContent='Retry add';
        setStatus('Could not save. Try again.',true);
      }
    });
    const view=button('View HQ',()=>send({type:'open',id}).catch(()=>{
      if(active())setStatus('Could not open Poko HQ. Try the extension icon.',true);
    }));
    view.className='secondary';
    body.append(add,view);
    const labels={0:'Queued ✓',1:'Ready for review',3:'Completed',4:'Processing',5:'Rejected'};
    async function refresh(){
      if(!active()||adding)return;
      clearTimeout(timer);
      const check=++request;
      try{
        const result=await send({type:'status',id,subject});
        if(!active()||check!==request)return;
        if(result.id!==id)throw Error('Ticket changed');
        const {queued,state}=result;
        add.disabled=queued;
        add.textContent=queued?labels[state]:'Add to queue';
        if(state!==0||status.textContent!=='Saved locally.')setStatus('');
        if(state===5)setStatus(result.hasFeedback?'Review rejected. Feedback saved locally.':'Review rejected.');
        showReview(result);
        // Only check the local queue while this ticket awaits a result.
        if(queued&&(state===0||state===4)&&!document.hidden)timer=setTimeout(refresh,3000);
      }catch{
        if(!active()||check!==request)return;
        showReview(null);
        add.textContent='Add to queue';
        add.disabled=false;
        setStatus('Local queue unavailable. Try again.',true);
        if(!document.hidden)timer=setTimeout(refresh,5000);
      }
    }
    document.documentElement.append(host);
    movable(root,host);
    refreshTicket=refresh;
    refresh();
  }
  function resume(){
    sync();
    if(!document.hidden)refreshTicket?.();
  }
  window.navigation?.addEventListener('currententrychange',()=>sync());
  setInterval(()=>sync(),250);
  addEventListener('popstate',()=>sync());
  addEventListener('pageshow',resume);
  addEventListener('focus',resume);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)clearTimeout(timer);
    else resume();
  });
  chrome.storage.onChanged.addListener(changes=>{if(changes.changed)refreshTicket?.();});
  sync();
})();
