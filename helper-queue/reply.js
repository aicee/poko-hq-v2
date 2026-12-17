// Only read the reply body for Insert. No message history or recipient text is needed.
(() => {
  const marker='insert Draft here Poko-chan';
  const ticketKeys=['data-poko-ticket-id','data-ticket-id','data-conversation-id'];
  const composerSelector='[data-testid="conversation-composer"]';
  const tiptap='div.tiptap.ProseMirror[role="textbox"][contenteditable="true"]';
  const inputSelector='textarea,[contenteditable="true"],[contenteditable="plaintext-only"]';
  const note=/internal|private|note|comment/i;
  const unavailable='Could not verify the reply box for this ticket. Select and copy the draft manually.';
  const occupied='The reply box already has content. Nothing was overwritten. Select and copy the draft manually.';

  // Helper's Tiptap node has no ticket ID. Never adopt an outgoing editor while
  // a same-tab URL transition leaves the prior ticket's panel on screen.
  const outgoing=new WeakSet();
  let routeId=pokoTicket(location.href);
  function routeChanged(id){
    if(routeId===id)return;
    if(routeId)for(const el of document.querySelectorAll(composerSelector+' '+tiptap))outgoing.add(el);
    routeId=id;
  }
  function visible(el){
    return !!el?.isConnected&&!el.closest('[inert],[hidden],[aria-hidden="true"]')&&
      !!el.getClientRects().length&&el.checkVisibility({visibilityProperty:true,opacityProperty:true});
  }
  function unique(scope,selector){
    const matches=[...scope.querySelectorAll(selector)].filter(visible);
    return matches.length===1?matches[0]:null;
  }
  function hints(el){
    return ['aria-label','placeholder','data-placeholder','data-testid','name','data-mode','data-type','id']
      .map(name=>el.getAttribute(name)||'').join(' ');
  }
  function matchesTicket(editor,id,conversation){
    const bindings=[];
    const collect=el=>{
      for(const key of ticketKeys)if(el?.hasAttribute(key))bindings.push(el.getAttribute(key));
    };
    for(let el=editor;el;el=el.parentElement)collect(el);
    if(conversation){
      collect(conversation.header);
      collect(conversation.thread);
      collect(conversation.recipients);
    }
    const form=editor.form||editor.closest('form');
    if(form){
      for(const input of form.querySelectorAll('input[type="hidden"][name="ticketId"],input[type="hidden"][name="conversationId"]'))bindings.push(input.value);
      if(form.getAttribute('action')){
        const ticket=pokoTicket(form.action);
        if(ticket)bindings.push(ticket);
      }
    }
    if(bindings.length)return bindings.every(value=>value===id);
    return !!conversation&&id===routeId&&!outgoing.has(editor);
  }
  function eligible(editor){
    if(!visible(editor)||editor.matches(':disabled,[readonly]')||
        editor.closest('[aria-disabled="true"],[aria-readonly="true"],[data-private-note],[data-internal-note]'))return false;
    if(!(editor instanceof HTMLTextAreaElement)&&!editor.isContentEditable)return false;
    for(let el=editor;el&&el!==document.body;el=el.parentElement)if(note.test(hints(el)))return false;
    return !/search|subject|feedback/i.test(hints(editor));
  }
  function conversationReply(id){
    const box=unique(document,composerSelector);
    if(!box||box.dataset.state!=='open')return null;
    const header=unique(box.parentElement,':scope > [data-testid="conversation-header"]');
    const thread=unique(box.parentElement,':scope > [data-testid="message-thread-panel"]');
    const recipients=unique(box,'[data-testid="reply-recipients"]');
    const edit=unique(box,'button[aria-label="Edit recipients"]');
    const fold=unique(box,'button[aria-label="Fold reply box"]');
    const area=unique(box,'[aria-label="Conversation editor"]');
    const editor=unique(box,inputSelector);
    if(!header||!thread||!recipients||!edit||edit.parentElement!==recipients.parentElement||!fold||
       !area||!editor?.matches(tiptap)||!area.contains(editor)||!eligible(editor))return null;
    const send=unique(box,'button[aria-label^="Send"]');
    if(!send||!area.parentElement.contains(send)||area.contains(send)||
       !/^Send(?: reply)?(?: (?:&|and) .+)?$/i.test(send.getAttribute('aria-label'))||note.test(hints(send)))return null;
    for(const el of box.querySelectorAll('[aria-selected="true"],[aria-pressed="true"],[data-state="active"],[data-placeholder]')){
      if(note.test(hints(el))||(el.matches('button,[role="tab"]')&&note.test(el.textContent)))return null;
    }
    const target={box,header,thread,recipients,edit,fold,area,editor,send};
    return matchesTicket(editor,id,target)?target:null;
  }
  function replyEditor(id){
    if(!id||pokoTicket(location.href)!==id||document.hidden)return null;
    // A closed or note-mode Helper panel must never fall through to generic inputs.
    if(document.querySelector(composerSelector))return conversationReply(id);
    const editors=[...document.querySelectorAll(inputSelector)].filter(el=>
      eligible(el)&&(el.matches('[data-poko-reply-composer],[data-reply-composer]')||/reply|respond to customer/i.test(hints(el)))&&matchesTicket(el,id,null));
    return editors.length===1?{editor:editors[0]}:null;
  }
  function check(target,id){
    const now=replyEditor(id);
    if(!target||!now||Object.keys(target).length!==Object.keys(now).length||
       Object.keys(target).some(key=>target[key]!==now[key]))throw Error(unavailable);
    const {editor}=target;
    if(target.box){
      // A blank Tiptap paragraph or the exact, unformatted demo marker only.
      const p=editor.firstChild;
      if(editor.childNodes.length!==1||p.nodeName!=='P'||p.contentEditable==='false'||p.childNodes.length>1)throw Error(occupied);
      const child=p.firstChild;
      if(child&&!(child.nodeName==='BR'&&child.contentEditable!=='false')&&
         !(child.nodeType===Node.TEXT_NODE&&(child.data===''||child.data===marker)))throw Error(occupied);
    }else if(editor instanceof HTMLTextAreaElement?editor.value!=='':
      editor.textContent!==''||[...editor.querySelectorAll('*')].some(n=>!n.matches('br,p,div')||n.contentEditable==='false')){
      throw Error(occupied);
    }
  }
  async function insert(target,id,draft){
    check(target,id);
    const {editor}=target;
    if(editor instanceof HTMLTextAreaElement){
      if(editor.maxLength>=0&&draft.length>editor.maxLength)throw Error('The draft is too long for this reply box. Select and copy it manually.');
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(editor,draft);
    }else{
      // Scope the edit to the verified element. Never simulate Enter, paste or a send action.
      const blocks=draft.split(/\r\n?|\n/).map(line=>{
        const p=document.createElement('p');
        if(line)p.textContent=line;
        else p.append(document.createElement('br'));
        return p;
      });
      editor.replaceChildren(...blocks);
    }
    editor.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:draft}));
    if(target.box){
      // Allow ProseMirror to reconcile its document before reporting success.
      await new Promise(resolve=>setTimeout(resolve,60));
      const actual=Array.from(editor.children,p=>p.textContent).join('\n');
      if(!editor.isConnected||pokoTicket(location.href)!==id||actual!==draft.replace(/\r\n?/g,'\n'))
        throw Error('Could not confirm insertion. Check the reply box before continuing. Nothing sent.');
    }
  }
  globalThis.pokoReply={replyEditor,insert,routeChanged};
})();
