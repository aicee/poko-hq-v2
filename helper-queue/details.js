// All lists use the selected ticket ID and its current local revision.
function createTicketDetails(labels,load,refresh,ticketTitle){
  const dialog=document.getElementById('ticket-details');
  const field=name=>dialog.querySelector('#detail-'+name);
  const scroll=dialog.querySelector('.detail-scroll');
  const columns=dialog.querySelector('.detail-columns');
  const close=dialog.querySelector('.detail-close');
  const more=field('more'),complete=field('complete');
  const footer=dialog.querySelector('footer');
  const confirmation=field('confirm'),ask=field('delete'),cancel=field('cancel'),remove=field('remove');
  let selected=null,version=0,revision=null,next=null;
  const dateFormat=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'});
  function timestamp(node,ms){
    if(ms){
      const time=new Date(ms);
      node.dateTime=time.toISOString();
      node.textContent=dateFormat.format(time);
    }else{
      node.removeAttribute('datetime');
      node.textContent='Not recorded';
    }
  }
  function set(name,value,blank='Not recorded'){
    const node=field(name);
    node.textContent=value||blank;
    node.classList.toggle('absent',!value);
  }
  function appendFeedback(entries){
    const box=field('feedback');
    for(const entry of entries){
      const article=document.createElement('article');
      if(entry.feedback){
        const actions=document.createElement('div');
        actions.className='feedback-actions';
        if(entry.created){
          const when=document.createElement('time');
          timestamp(when,entry.created);
          actions.append(when);
        }
        const button=document.createElement('button');
        button.type='button';
        button.textContent='Delete';
        button.disabled=field('state').dataset.state==='4';
        button.onclick=()=>{
          if(confirm('Permanently delete this comment from Ticket details and Feedback History?')){
            update('removeFeedback',entry.reviewId);
          }
        };
        actions.append(button);
        const comment=document.createElement('p');
        comment.textContent=entry.feedback;
        const outcome=document.createElement(entry.lesson?'details':'span');
        outcome.className='outcome';
        if(entry.lesson){
          const summary=document.createElement('summary');
          summary.textContent=entry.outcome;
          const lesson=document.createElement('p');
          lesson.textContent=entry.lesson;
          outcome.append(summary,lesson);
        }else outcome.textContent=entry.outcome;
        article.append(actions,comment,outcome);
      }
      if(entry.draft){
        const prior=document.createElement('details');
        const label=document.createElement('summary');
        label.textContent='Previous draft';
        const text=document.createElement('p');
        text.textContent=entry.draft;
        prior.append(label,text);
        article.append(prior);
      }
      box.append(article);
    }
  }
  function present(ticket){
    if(!confirmation.hidden&&ticket.revision!==revision){
      confirmRemoval(false);
      close.focus();
    }
    revision=ticket.revision;
    ask.hidden=ask.disabled=false;
    complete.hidden=ticket.state===3||ticket.state===5;
    complete.disabled=![0,1].includes(ticket.state);
    const state=field('state');
    state.textContent=labels.get(ticket.state);
    state.dataset.state=ticket.state;
    state.hidden=false;
    set('issue',ticket.issue);
    set('sentiment',ticket.sentiment);
    set('confidence',ticket.confidence,'Not rated');
    field('confidence').dataset.level=ticket.confidence||'';
    set('reason',ticket.reason);
    set('draft',ticket.draft,'No draft saved.');
    timestamp(field('updated'),ticket.updated);
    field('feedback').replaceChildren();
    if(ticket.feedback.length)appendFeedback(ticket.feedback);
    else{
      const empty=document.createElement('p');
      empty.className='absent';
      empty.textContent='No feedback yet.';
      field('feedback').append(empty);
    }
    columns.hidden=false;
    field('open').hidden=false;
  }
  async function read(older=false){
    const id=selected;
    const request=++version;
    if(!older)ask.disabled=complete.disabled=true;
    more.disabled=true;
    try{
      const ticket=await load(id,older?next:undefined);
      if(request!==version||selected!==id||!dialog.open)return;
      if(!ticket){dialog.close();return;}
      if(ticket.id!==id)throw Error('Ticket changed');
      if(older&&ticket.revision!==revision){await read();return;}
      if(older)appendFeedback(ticket.feedback);
      else present(ticket);
      next=ticket.next;
      more.hidden=!next;
      field('notice').hidden=true;
    }catch{
      if(request!==version)return;
      field('notice').textContent='Ticket details are unavailable. Close and reopen to try again.';
      field('notice').hidden=false;
      if(!older)columns.hidden=true;
    }finally{
      if(request===version)more.disabled=false;
    }
  }
  function open(id,url){
    confirmRemoval(false);
    ask.hidden=complete.hidden=true;
    selected=id;
    revision=null;
    field('subject').textContent=ticketTitle(id);
    field('open').href=url;
    field('open').hidden=field('state').hidden=columns.hidden=true;
    field('updated').textContent='…';
    field('notice').textContent='Loading ticket…';
    field('notice').hidden=false;
    dialog.showModal();
    scroll.scrollTop=0;
    read();
  }
  function confirmRemoval(show){
    footer.hidden=show;
    confirmation.hidden=!show;
    columns.inert=show;
    cancel.disabled=remove.disabled=false;
    if(show){
      scroll.scrollTop=0;
      cancel.focus({preventScroll:true});
    }
  }
  ask.onclick=()=>confirmRemoval(true);
  cancel.onclick=()=>{confirmRemoval(false);ask.focus();};
  dialog.addEventListener('cancel',event=>{
    if(!confirmation.hidden&&!remove.disabled){
      event.preventDefault();
      cancel.click();
    }
  });
  remove.onclick=()=>update('removeTicket');
  complete.onclick=()=>update('completeTicket');
  async function update(type,reviewId){
    if(!dialog.open||remove.disabled||confirmation.hidden===(type==='removeTicket'))return;
    const id=selected;
    const request=++version;
    remove.disabled=cancel.disabled=ask.disabled=complete.disabled=columns.inert=true;
    try{
      const result=await chrome.runtime.sendMessage({type,id,revision,reviewId});
      if(!result?.ok||result.id!==id)throw Error('Update failed');
      if(request===version&&selected===id&&dialog.open){
        if(type==='removeTicket')dialog.close();
        else{
          confirmRemoval(false);
          close.focus({preventScroll:true});
          await read();
        }
      }
      await refresh();
    }catch{
      if(request!==version||selected!==id||!dialog.open)return;
      confirmRemoval(false);
      columns.inert=true;
      field('notice').textContent=type==='completeTicket'
        ?'Could not confirm completion. Refresh the list and reopen the ticket to try again.'
        :'Could not confirm deletion. Refresh the list and reopen the ticket to try again.';
      field('notice').hidden=false;
      scroll.scrollTop=0;
      close.focus();
    }
  }
  more.onclick=()=>read(true);
  close.onclick=()=>dialog.close();
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
  window.addEventListener('hashchange',()=>dialog.close());
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    const id=selected;
    selected=null;
    ++version;
    for(const name of ['subject','issue','sentiment','draft','feedback','confidence','reason','updated','state'])field(name).replaceChildren();
    field('open').removeAttribute('href');
    const trigger=Array.from(document.querySelectorAll('.ticket-details-trigger')).find(el=>el.dataset.id===id);
    trigger?.focus({preventScroll:true});
  });
  return {
    open,
    trigger(id,url){
      const title=ticketTitle(id);
      const button=document.createElement('button');
      button.type='button';
      button.className='ticket-details-trigger';
      button.dataset.id=id;
      button.setAttribute('aria-haspopup','dialog');
      button.setAttribute('aria-label','Ticket details for '+title);
      const text=document.createElement('strong');
      text.textContent=title;
      button.append(text);
      button.onclick=()=>open(id,url);
      return button;
    },
    changed(ids,rows){
      if(!dialog.open)return;
      if(!ids.includes(selected)){dialog.close();return;}
      const subject=field('subject');
      const title=ticketTitle(selected);
      if(subject.textContent!==title)subject.textContent=title;
      if(remove.disabled)return;
      if(!rows||rows.find(row=>row.id===selected)?.revision!==revision)read();
    }
  };
}
