// Only the HQ Settings page requests the private file. No rule text goes into extension storage.
function createPlaybookSettings(){
  const el=name=>document.getElementById('book-'+name);
  const edit=el('edit'),form=el('form'),editor=el('editor');
  let current=null,editingVersion=null,busy=false,request=0;
  const editing=()=>editingVersion!==null;
  function message(text,saved=false){
    el('message').classList.toggle('saved',saved);
    el('message').textContent=text;
  }
  const decisions={add:'Add to playbook',keep:'Keep existing',replace:'Replace existing',dismiss:'Dismiss'};
  function showSuggestions(items){
    const {awaiting=0,moreSuggestions=0}=current||{};
    el('suggestions').hidden=!items.length&&!awaiting;
    el('awaiting').hidden=!awaiting;
    el('awaiting').textContent=awaiting===1?'Poko-chan will check one comment for reusable guidance on the next queue run.':
      awaiting+' comments are waiting for Poko-chan to review on the next queue run.';
    el('more').hidden=!moreSuggestions;
    el('more').textContent=moreSuggestions+' more to review after these.';
    el('proposals').replaceChildren(...items.map(({key,wording,conflicts=[],stale,duplicate,section})=>{
      const card=document.createElement('article');
      const version=current.book?.version;
      const conflict=conflicts.length>0;
      function line(tag,text){
        const node=document.createElement(tag);
        node.textContent=text;
        card.append(node);
      }
      if(section)line('small',section);
      if(conflict){
        line('h4','Possible conflict');
        line('small',conflicts.length===1?'Existing rule':'Existing rules');
        for(const rule of conflicts)line('p',rule);
        line('small','Suggested replacement');
      }else if(duplicate)line('h4','Already covered');
      else line('h4','Needs approval');
      line('p',wording);
      if(stale)line('aside','A rule changed. Review your saved rules before dismissing this suggestion.');
      const actions=document.createElement('div');
      actions.className='book-actions';
      const choices=duplicate||stale?['dismiss']:conflict?['keep','replace']:['add','dismiss'];
      for(const action of choices){
        const button=document.createElement('button');
        button.type='button';
        button.className='button button-sm '+(action===choices[0]?'button-primary':'button-outline');
        button.textContent=action==='replace'&&conflicts.length>1?'Replace '+conflicts.length+' rules':decisions[action];
        button.onclick=()=>sync({type:'decideSuggestion',key,action,version});
        actions.append(button);
      }
      card.append(actions);
      return card;
    }));
  }
  function controls(){
    const {book}=current||{};
    const editingNow=editing();
    for(const button of el('proposals').querySelectorAll('button'))button.disabled=busy||!book||editingNow;
    edit.hidden=editingNow;
    edit.disabled=busy||!book;
    form.hidden=!editingNow;
    el('preview').hidden=editingNow;
    el('save').disabled=busy||!book||editingVersion!==book.version;
    editor.readOnly=busy;
    el('cancel').disabled=busy;
  }
  function render(){
    const {book,standingRule}=current||{};
    el('path').textContent=current?.path||'PLAYBOOK.md beside AGENTS.md';
    el('standing').hidden=!standingRule;
    if(standingRule){
      el('standing-title').textContent=standingRule.title;
      el('steps').replaceChildren(...standingRule.steps.map(step=>{
        const item=document.createElement('li');
        item.textContent=step;
        return item;
      }));
    }
    const rules=book?.rules||[];
    const count=rules.filter(line=>!line.startsWith('### ')).length;
    el('count').textContent=book?'1 standing · '+count+' saved':'';
    el('empty').hidden=!book||!!rules.length;
    el('unavailable').hidden=!!book;
    el('unavailable').textContent=!current?'Check the local bridge and reload HQ.':
      current.recovery?'A save was interrupted. Compare PLAYBOOK.md.recovery with PLAYBOOK.md in the folder below. Keep your changes in PLAYBOOK.md and move the recovery file aside.':
      current.error||'Cannot read PLAYBOOK.md. Check the file permissions, headings and bullet format. Queue processing is paused until access is restored.';
    el('rules').replaceChildren(...rules.map(text=>{
      const item=document.createElement('li');
      if(text.startsWith('### ')){
        item.className='book-section';
        const title=document.createElement('h4');
        title.textContent=text.slice(4);
        item.append(title);
        return item;
      }
      const line=document.createElement('div');
      line.textContent=text;
      if(current.learned?.includes(text)){
        const source=document.createElement('small');
        source.textContent='Learned from feedback';
        line.append(source);
      }
      item.append(line);
      return item;
    }));
    showSuggestions(current?.suggestions||[]);
    el('state').textContent=book?'Always applied':'Paused';
    el('state').dataset.active=String(!!book);
    if(editing()&&book&&book.version!==editingVersion)message('The saved file changed. Copy any unsaved edits, then cancel and reopen the editor.');
    controls();
  }
  async function sync(change){
    if(busy)return;
    const index=++request;
    if(change){busy=true;controls();message('');}
    try{
      const result=await chrome.runtime.sendMessage(change||{type:'playbook'});
      if(index!==request)return;
      if(!result?.ok||!result.settings)throw Error();
      const unchanged=JSON.stringify(result.settings)===JSON.stringify(current);
      current=result.settings;
      if(result.conflict)message('Settings changed elsewhere. Check the latest values before trying again.');
      else if(change?.type==='decideSuggestion'){
        const confirmations={add:'Rule added to your playbook.',replace:'Existing wording replaced.',keep:'Existing wording kept.',dismiss:'Suggestion dismissed.'};
        message(confirmations[change.action],true);
      }
      else if(change?.type==='savePlaybook'){
        editingVersion=null;
        editor.value='';
        message('Playbook rules saved on this Mac.',true);
      }
      if(!change&&!unchanged&&el('message').classList.contains('saved'))message('');
      if(change||!unchanged)render();
    }catch{
      if(index!==request)return;
      current=null;
      render();
      if(change)message('Could not verify the change. Check the local bridge and file before trying again.');
    }finally{
      if(change){busy=false;controls();}
    }
  }
  edit.onclick=()=>{
    editingVersion=current.book.version;
    editor.value=current.book.text;
    message('');controls();editor.focus();
  };
  el('cancel').onclick=()=>{
    editingVersion=null;editor.value='';message('');controls();edit.focus();
  };
  form.onsubmit=async event=>{
    event.preventDefault();
    if(el('save').disabled)return;
    const hasRule=editor.value.split('\n').some(line=>line.trim()&&line.trim()!=='---'&&!line.trim().startsWith('### '));
    if(!hasRule&&current.book.rules.length&&!confirm('Remove all approved playbook rules?'))return;
    await sync({type:'savePlaybook',text:editor.value,version:editingVersion});
    if(!editing())edit.focus();
  };
  const refresh=()=>{if(!document.hidden&&!document.getElementById('settings').hidden)sync();};
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('focus',refresh);
  setInterval(refresh,3000);
  return refresh;
}
