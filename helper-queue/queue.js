const $ = selector => document.querySelector(selector);
const buttonAudio=new AudioContext();
const buttonGain=buttonAudio.createGain();
buttonGain.gain.value=.45;
buttonGain.connect(buttonAudio.destination);
const loadSound=file=>fetch('sounds/'+file)
  .then(response=>response.arrayBuffer())
  .then(bytes=>buttonAudio.decodeAudioData(bytes))
  .catch(()=>null);
const keySamples=loadSound('asus-kbd-medium.mp3');
const logoMelody=loadSound('poko.wav');
let playingMelody;
const themeSounds={desktop:loadSound('toggle-off.wav'),daybook:loadSound('toggle-on.wav')};
document.addEventListener('click',async event=>{
  // Ignore scripted clicks, such as expanding the office while enlarging it.
  if(!event.isTrusted||!event.target.closest('button:enabled,a[href],input[type=radio]:enabled'))return;
  if(buttonAudio.state==='suspended')await buttonAudio.resume();
  const logo=event.target.closest('a.brand');
  if(logo||event.target.matches('#appearance input[name="theme"]')){
    const sound=await (logo?logoMelody:themeSounds[event.target.value]);
    if(!sound)return;
    const source=buttonAudio.createBufferSource();
    source.buffer=sound;
    source.connect(buttonGain);
    if(logo){
      playingMelody?.stop();
      playingMelody=source;
    }
    source.start();
    return;
  }
  const buffer=await keySamples;
  if(!buffer)return;
  // Button Sounds 1.0.2 has six ASUS key presses, each followed by its release 200 ms later.
  const offset=1+Math.floor(Math.random()*6);
  const now=buttonAudio.currentTime;
  for(const release of [false,true]){
    const source=buttonAudio.createBufferSource();
    source.buffer=buffer;
    source.connect(buttonGain);
    source.start(now+(release ? .085 : 0),offset+(release ? .2 : 0),.18);
  }
},true);

// Preserve the stored codes. The Tickets filters define the labels and display order.
const labels = new Map(Array.from(
  document.querySelectorAll('.tabs [data-filter]:not([data-filter="all"])'),
  button => [Number(button.dataset.filter),button.textContent]
));
const search = $('#inbox input[type=search]');
const origin = 'https://helper-pocket.vercel.app';
// Read the browser's local clock, including after sleep or a time-zone change.
let displayName='';
function updateGreeting() {
  const now = new Date();
  const hour = now.getHours();
  const period = hour < 5 || hour >= 18 ? 'evening' : hour < 12 ? 'morning' : 'afternoon';
  const greeting = $('.greeting');
  if (greeting.dataset.period !== period||greeting.dataset.name!==displayName) {
    greeting.dataset.name=displayName;
    greeting.dataset.period = period;
    $('#salutation').textContent = displayName?'Good '+period:'Good';
    $('.greeting strong').textContent=(displayName||period)+'!';
  }
  const date = now.toLocaleDateString('en-US', {weekday:'short',month:'long',day:'numeric',year:'numeric'});
  if ($('.page-heading time').textContent !== date) $('.page-heading time').textContent = date;
}
updateGreeting();
chrome.runtime.sendMessage({type:'profile'}).then(profile=>{
  if(profile?.ok&&profile.name){displayName=profile.name;updateGreeting();}
}).catch(()=>{}); // The local bridge may still need setup.
setInterval(updateGreeting, 30000);
window.addEventListener('focus', updateGreeting);
document.addEventListener('visibilitychange', () => { if (!document.hidden) updateGreeting(); });
let rows=[],connected=false,ids=[], states={}, filter='all', serial=0;
function stateOf(id){
  const state=states['state:'+id] ?? 0;
  return state===2 ? 1 : state; // Older local records awaiting human review.
}
function make(tag,text) {
  const node=document.createElement(tag);
  node.textContent=text;
  return node;
}
const summaries=new Map();
const tabs=$('#inbox .tabs');
function layout(){
  const overview=document.body.classList.contains('daybook')&&!$('#overview').hidden;
  if(overview)$('#overview').append(tabs);
  else $('#inbox .table-toolbar').prepend(tabs);
}
function selectTheme(){
  const value=document.body.classList.contains('daybook')?'daybook':'desktop';
  $('#appearance input[value="'+value+'"]').checked=true;
}
$('#appearance').onchange=async event=>{
  $('#theme-message').textContent='';
  try{
    await chrome.storage.local.set({theme:event.target.value});
  }catch{
    selectTheme();
    $('#theme-message').textContent='Could not save your theme. Try again.';
  }
};
let daybookFolded=false;
function sizeOffice(large){
  $('.office-window').classList.toggle('large',large);
  const restore=document.body.classList.contains('daybook')?'Use narrower layout':'Restore office';
  $('#large').title=large?restore:'Enlarge office';
  $('#large').setAttribute('aria-label',$('#large').title);
}
function foldOffice(folded){
  $('.office-interior').hidden=folded;
  $('#fold').setAttribute('aria-expanded',String(!folded));
  $('#fold').setAttribute('aria-label',folded?'Show office':'Collapse office');
  if(folded&&!document.body.classList.contains('daybook'))sizeOffice(false);
}
watchTheme((daybook,folded=daybookFolded)=>{
  daybookFolded=folded;
  search.placeholder=daybook?'Search title, ID, issue or sentiment…':'Search tickets…';
  document.body.classList.toggle('daybook',daybook);
  sizeOffice(daybook);
  foldOffice(daybook&&folded);
  selectTheme();
  const greeting=$('.greeting');
  if(daybook)$('#overview').prepend(greeting);
  else $('.office-interior').append(greeting);
  if(!$('#overview').hidden)filter='all';
  layout();
  render();
  document.body.classList.remove('theme-pending');
});
function ticketSentiment(id){
  const text=summaries.get(id)?.sentiment?.trim();
  const cell=make('span',text||'—');
  cell.className='sentiment';
  if(text){
    const tone=text.match(/^(concerned|frustrated)\b/i);
    if(tone)cell.classList.add(tone[1].toLowerCase());
    cell.prepend(document.createElement('span'));
  }else{
    cell.classList.add('absent');
    cell.title='Sentiment not recorded';
  }
  return cell;
}
function ticketStatus(id){
  const state=stateOf(id);
  const badge=make('span',labels.get(state));
  badge.className='status-badge';
  badge.dataset.state=state;
  return badge;
}
const ticketDetails=createTicketDetails(labels,async(id,before)=>{
  const result=await chrome.runtime.sendMessage({type:'details',id,before});
  if(!result?.ok)throw Error('Local bridge unavailable');
  return result.ticket;
},refresh,id=>summaries.get(id)?.subject||'Untitled ticket');
const helperURL=id=>origin+'/all?id='+encodeURIComponent(id);
const feedbackDate=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'});
function feedbackRow({id,feedback,created,outcome,lesson}){
  const item=document.createElement('li');
  item.className='row';
  const comment=make('button',feedback);
  comment.className='feedback-text';
  comment.setAttribute('aria-expanded','false');
  comment.onclick=()=>comment.setAttribute('aria-expanded',comment.getAttribute('aria-expanded')!=='true');
  const date=make('time',created?feedbackDate.format(created):'Not recorded');
  if(created)date.dateTime=new Date(created).toISOString();
  const open=make('button','Open Ticket');
  open.className='button open-ticket';
  open.dataset.id=id;
  open.setAttribute('aria-haspopup','dialog');
  open.onclick=()=>ticketDetails.open(id,helperURL(id));
  const badge=make(lesson?'button':'span',outcome);
  badge.className='status-badge outcome';
  badge.dataset.outcome=outcome;
  item.append(comment,badge,date,make('strong',id),open);
  if(lesson){
    const text=make('div',lesson);
    text.className='lesson';
    text.hidden=true;
    badge.setAttribute('aria-expanded','false');
    badge.onclick=()=>{
      text.hidden=!text.hidden;
      badge.setAttribute('aria-expanded',String(!text.hidden));
    };
    item.append(text);
  }
  return item;
}
function syncHistoryButtons(){
  for(const button of document.querySelectorAll('#feedback-list .open-ticket')){
    button.disabled=!ids.includes(button.dataset.id);
    button.textContent=button.disabled?'Not in HQ':'Open Ticket';
  }
}
function render(){
  syncHistoryButtons();
  const processing=ids.filter(id=>stateOf(id)===4).length;
  document.querySelectorAll('[data-count="all"]').forEach(el=>{ el.textContent=ids.length; });
  tabs.querySelectorAll('button').forEach(el=>{
    const state=el.dataset.filter;
    el.dataset.total=state==='all'?ids.length:ids.filter(id=>stateOf(id)===Number(state)).length;
    const selected=state===filter;
    el.classList.toggle('selected',selected);
    el.setAttribute('aria-pressed',String(selected));
  });
  const query=search.value.trim().toLowerCase();
  const daybook=document.body.classList.contains('daybook');
  const visible=ids.filter(id=>{
    if(filter!=='all'&&stateOf(id)!==Number(filter))return false;
    const row=summaries.get(id);
    return id.toLowerCase().includes(query)||row.subject?.toLowerCase().includes(query)||daybook&&
      [row.issue,row.sentiment].some(text=>text?.toLowerCase().includes(query));
  });
  const list=$('#queue');
  const focused=list.contains(document.activeElement)?document.activeElement:null;
  const focusedRow=focused?.closest('li');
  const previous=new Map(Array.from(list.children,item=>[item.dataset.id,item]));
  const next=visible.map(id=>{
    const old=previous.get(id);
    const row=summaries.get(id);
    if(old && old.daybook===daybook && old.ticket.state===row.state &&
       old.ticket.subject===row.subject && old.ticket.sentiment===row.sentiment)return old;
    const item=document.createElement('li');
    item.className='row';
    item.dataset.id=id;
    item.ticket=row;
    item.daybook=daybook;
    const link=make('a',daybook?'Open ':'Open →');
    if(daybook)link.append(make('span','in Helper '),'↗');
    link.className='button open-ticket';
    link.href=helperURL(id);
    link.target='_blank';link.rel='noreferrer';link.setAttribute('aria-label',daybook?'Open in Helper, ticket '+id:'Open ticket '+id);
    const trigger=ticketDetails.trigger(id,link.href);
    item.append(trigger,ticketSentiment(id),ticketStatus(id),link);
    return item;
  });
  const keep=new Set(next);
  for(const item of previous.values())if(!keep.has(item))item.remove();
  next.forEach((item,index)=>{
    if(list.children[index]!==item)list.insertBefore(item,list.children[index]||null);
  });
  if(focused&&document.activeElement!==focused){
    const replacement=next.find(item=>item.dataset.id===focusedRow.dataset.id);
    const fallback=tabs.closest('[hidden]')?$('#see-all'):tabs.querySelector('.selected');
    (replacement?.querySelector(focused.tagName)||fallback).focus({preventScroll:true});
  }
  $('#status').hidden=visible.length>0;
  $('#status').textContent=ids.length?'No tickets match this view.':'Your queue is empty. Open a ticket and choose Add to queue.';
  $('#summary').textContent=visible.length+' of '+ids.length+' tickets  ·  Saved locally';
  $('#clear').disabled=!ids.length;
  const progress=processing?'Processing '+processing+(processing===1?' ticket':' tickets'):'';
  if($('#processing').textContent!==progress)$('#processing').textContent=progress;
  $('.office-caption').lastChild.textContent=' '+(progress||'Ready when you are');
  $('.office').classList.toggle('office-working',processing>0);
  if(!connected)error('Connecting to the local Poko queue…');
}
function error(message){$('#status').hidden=false;$('#status').textContent=message;}
async function refresh(){
  const request=++serial;
  try{
    const result=await chrome.runtime.sendMessage({type:'list'});
    if(!result?.ok)throw Error();
    if(request!==serial)return;
    if(connected&&JSON.stringify(rows)===JSON.stringify(result.rows)&&$('#status').hidden)return;
    rows=result.rows;
    summaries.clear();
    for(const row of rows)summaries.set(row.id,row);
    connected=true;
    const saved=Object.fromEntries(rows.map(row=>['state:'+row.id,row.state]));
    if(request!==serial)return;
    ids=rows.map(row=>row.id);states=saved;
    render();
    ticketDetails.changed(ids,rows);
  }catch{connected=false;error('Poko is disconnected. Check the local bridge and refresh.');}
}
let historyVersion=0,historyEntries;
const historyTabs=$('#history .tabs');
const historySearch=$('#history input[type=search]');
historySearch.oninput=filterFeedback;
$('#refresh-feedback').onclick=refreshFeedback;
function filterFeedback(){
  if(!historyEntries)return;
  const category=historyTabs.querySelector('.selected').textContent;
  const query=historySearch.value.trim().toLowerCase();
  const visible=historyEntries.filter(({outcome,feedback,id})=>{
    const matches=category==='All feedbacks'||category===outcome;
    return matches&&(!query||feedback.toLowerCase().includes(query)||id.toLowerCase().includes(query));
  });
  const total=historyEntries.length;
  $('#feedback-summary').textContent=`${visible.length} of ${total} ${total===1?'comment':'comments'} · Saved locally`;
  $('#feedback-list').replaceChildren(...visible.map(feedbackRow));
  syncHistoryButtons();
  const notice=$('#history p');
  notice.textContent=historyEntries.length?'No feedback matches this view.':'No saved feedback yet.';
  notice.hidden=visible.length>0;
}
for(const button of historyTabs.children)button.onclick=()=>{
  if(button.classList.contains('selected'))return;
  for(const tab of historyTabs.children){
    tab.classList.toggle('selected',tab===button);
    tab.setAttribute('aria-pressed',String(tab===button));
  }
  filterFeedback();
};
async function refreshFeedback(){
  const request=++historyVersion;
  const list=$('#feedback-list'),notice=$('#history p'),count=$('#history .count-badge');
  try{
    const result=await chrome.runtime.sendMessage({type:'feedback'});
    if(!result?.ok)throw Error();
    if(request!==historyVersion)return;
    if(JSON.stringify(result.entries)===JSON.stringify(historyEntries))return;
    historyEntries=result.entries;
    count.textContent=historyEntries.length;
    count.hidden=false;
    filterFeedback();
  }catch{
    if(request!==historyVersion)return;
    historyEntries=null;
    count.hidden=true;
    $('#feedback-summary').textContent='';
    list.replaceChildren();
    notice.textContent='Feedback is unavailable. Check the local bridge.';
    notice.hidden=false;
  }
}
const refreshSettings=createPlaybookSettings();
function navigate(){
  const key=location.hash.slice(1);
  const page=['tickets','feedback','settings'].includes(key)?key:'overview';
  const title={tickets:'Tickets',feedback:'Feedback History',settings:'Settings',overview:'Overview'}[page];
  $('#crumb').textContent=title;
  $('#overview').hidden=page!=='overview';
  $('#see-all').hidden=page!=='overview';
  $('#inbox .table-toolbar').hidden=page!=='tickets';
  $('#inbox').hidden=page==='feedback'||page==='settings';
  $('#settings').hidden=page!=='settings';
  if(page==='settings')refreshSettings();
  $('#history').hidden=page!=='feedback';
  if(page==='feedback')refreshFeedback();
  $('#heading').textContent=page==='overview'?'Inbox':'Tickets';
  document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash==='#'+page));
  layout();
  filter='all';search.value='';render();window.scrollTo(0,0);
}
window.addEventListener('hashchange',navigate);
document.querySelectorAll('.tabs [data-filter]').forEach(btn=>btn.onclick=()=>{
  filter=btn.dataset.filter;
  render();
});
search.oninput=render;
$('#see-all').onclick=()=>{ location.hash='tickets'; };
$('#fold').onclick=()=>{
  const folded=!$('.office-interior').hidden;
  foldOffice(folded);
  if(document.body.classList.contains('daybook')){
    daybookFolded=folded;
    chrome.storage.local.set({officeFolded:folded}).catch(()=>{
      $('#processing').textContent='Could not save office preference.';
    });
  }
};
$('#large').onclick=()=>{
  if($('.office-interior').hidden)$('#fold').click();
  sizeOffice(!$('.office-window').classList.contains('large'));
};
$('#clear').onclick=async()=>{
  if(!confirm('Clear queued tickets, drafts, findings and active claims? Saved feedback will remain.'))return;
  $('#clear').disabled=true;
  try{
    if(!(await chrome.runtime.sendMessage({type:'clear',revision:rows.map(row=>row.revision)}))?.ok)throw Error();
    filter='all';search.value='';await refresh();
  }catch{error('Could not clear queue. Refresh and try again.');$('#clear').disabled=false;}
};
$('#refresh').onclick=refresh;
chrome.storage.onChanged.addListener(changes=>{
  if(changes.officeFolded){
    daybookFolded=changes.officeFolded.newValue===true;
    if(document.body.classList.contains('daybook'))foldOffice(daybookFolded);
  }
  if(!changes.changed)return;
  refresh();
  if(!$('#history').hidden)refreshFeedback();
});
navigate();refresh();
setInterval(()=>{
  if(document.hidden)return;
  refresh();
  if(!$('#history').hidden)refreshFeedback();
},3000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
