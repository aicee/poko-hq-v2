// One local, read-only view for both ticket lists. Only the selected ticket is requested.
function createTicketDetails(labels,load){
  const dialog=document.getElementById('ticket-details');
  const field=name=>dialog.querySelector('#detail-'+name);
  const scroll=dialog.querySelector('.detail-scroll');
  const columns=dialog.querySelector('.detail-columns');
  const close=dialog.querySelector('.detail-close');
  const more=field('more');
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
      if(entry.created){
        const when=document.createElement('time');
        timestamp(when,entry.created);
        article.append(when);
      }
      if(entry.feedback){
        const comment=document.createElement('p');
        comment.textContent=entry.feedback;
        article.append(comment);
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
    revision=ticket.revision;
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
    selected=id;
    revision=null;
    field('id').textContent=id;
    field('open').href=url;
    field('open').hidden=field('state').hidden=columns.hidden=true;
    field('updated').textContent='…';
    field('notice').textContent='Loading ticket…';
    field('notice').hidden=false;
    dialog.showModal();
    scroll.scrollTop=0;
    read();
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
    for(const name of ['id','issue','sentiment','draft','feedback','confidence','reason','updated','state'])field(name).replaceChildren();
    field('open').removeAttribute('href');
    const trigger=Array.from(document.querySelectorAll('.ticket-details-trigger')).find(el=>el.dataset.id===id);
    trigger?.focus({preventScroll:true});
  });
  return {
    trigger(id,url){
      const button=document.createElement('button');
      button.type='button';
      button.className='ticket-details-trigger';
      button.dataset.id=id;
      button.setAttribute('aria-haspopup','dialog');
      button.setAttribute('aria-label','Ticket details for '+id);
      const text=document.createElement('strong');
      text.textContent=id;
      button.append(text);
      button.onclick=()=>open(id,url);
      return button;
    },
    changed(ids,rows){
      if(!dialog.open)return;
      if(!ids.includes(selected)){dialog.close();return;}
      if(!rows||rows.find(row=>row.id===selected)?.revision!==revision)read();
    }
  };
}
