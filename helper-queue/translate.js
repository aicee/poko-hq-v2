// Only the current draft is passed to Google, on a trusted click. No external assets.
globalThis.pokoTranslation=(()=>{
  // Google's web input accepts 5,000 characters. Keep encoded URLs below 8 KiB too.
  function partsFor(text){
    const parts=[];
    let start=0;
    while(start<text.length){
      let end=start, bytes=0, word=0;
      for(const character of text.slice(start)){
        bytes+=encodeURIComponent(character).length;
        if(end-start+character.length>5000||bytes>7600)break;
        end+=character.length;
        if(/\s/u.test(character))word=end;
      }
      if(end<text.length&&word>start+(end-start)/2)end=word;
      parts.push(text.slice(start,end));
      start=end;
    }
    return parts;
  }
  const style=`
    .draft-heading{display:flex;align-items:center;justify-content:space-between;gap:6px;margin:0 0 5px}
    .draft-heading label{margin:0 auto 0 0}
    .draft-heading select{max-width:110px;font:inherit;font-size:11px;color:#526044;background:#fffaf0;
      border:1px solid #b1b79c;border-radius:3px;padding:3px}
    .draft-heading .translate{box-sizing:border-box;flex:none;display:inline-grid;place-items:center;
      width:27px;height:27px;min-height:0;padding:0;border:1px solid #a5b18e;border-radius:4px;
      color:#4b633c;background:#eef2e1;box-shadow:1px 1px 0 #d1d7bd}
    @media (hover:hover) and (pointer:fine) { .draft-heading .translate:enabled:hover{background:#dce7cb;color:#35492b} }
    .draft-heading .translate:enabled:active{box-shadow:none;transform:translate(1px,1px)}
  `;
  function heading(label,draft,verify,notify){
    const row=document.createElement('div');
    row.className='draft-heading';
    const picker=document.createElement('select');
    picker.setAttribute('aria-label','Draft part to translate');
    const launch=document.createElement('button');
    launch.type='button';
    launch.className='translate';
    launch.setAttribute('aria-label','Translate draft with Google Translate');
    launch.title='Send draft text to Google Translate in a new tab · English';
    launch.innerHTML=`<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">
      <path d="M2 5h13M8.5 2v3M12 5c-.8 4.8-4 8.3-9.5 11M5 8c1.2 3 3.7 5.6 6.5 7M12 22l5-12 5 12M14 18h6"/>
    </svg>`;
    row.append(label,picker,launch);
    let parts=[],pending=false;
    function update(){
      parts=partsFor(draft.value.toWellFormed());
      picker.hidden=parts.length<2;
      picker.replaceChildren();
      if(!picker.hidden){
        parts.forEach((_,i)=>picker.add(new Option('Part '+(i+1)+' of '+parts.length,String(i))));
      }
      launch.disabled=!draft.value.trim();
    }
    launch.onclick=async event=>{
      if(!event.isTrusted||pending||!row.isConnected)return;
      const original=draft.value,part=Number(picker.value);
      const text=parts[part];
      if(!text||!original.trim()||parts.join('')!==original.toWellFormed())return;
      pending=true;
      try{
        const valid=await verify(original);
        if(!row.isConnected||original!==draft.value||Number(picker.value)!==part)return;
        if(!valid){notify('This review changed. Reopen it before translating.');return;}
        const url='https://translate.google.com/?sl=auto&tl=en&text='+encodeURIComponent(text)+'&op=translate';
        window.open(url,'_blank','noopener,noreferrer');
      }catch{
        if(row.isConnected)notify('Could not verify the current draft. Please try again.');
      }finally{pending=false;}
    };
    update();
    return {row,update};
  }
  return {style,heading};
})();
