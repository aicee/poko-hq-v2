const $ = selector => document.querySelector(selector);
// Preserve the stored codes. The Tickets filters define the labels and display order.
const labels = new Map(Array.from(
  document.querySelectorAll('.tabs [data-filter]:not([data-filter="all"])'),
  button => [Number(button.dataset.filter),button.textContent]
));
const search = $('input[type=search]');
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
const sentiments=new Map();
function ticketSentiment(id){
  const text=sentiments.get(id)?.trim();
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
},refresh);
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
  document.querySelectorAll('.tabs button').forEach(el=>{
    const selected=el.dataset.filter===filter;
    el.classList.toggle('selected',selected);
    el.setAttribute('aria-pressed',String(selected));
  });
  const query=search.value.trim().toLowerCase();
  const visible=ids.filter(id=>(filter==='all'||stateOf(id)===Number(filter))&&id.toLowerCase().includes(query));
  $('#queue').replaceChildren(...visible.map(id=>{
    const item=document.createElement('li');
    item.className='row';
    const link=make('a','Open →');
    link.className='button open-ticket';
    link.href=helperURL(id);
    link.target='_blank';link.rel='noreferrer';link.setAttribute('aria-label','Open ticket '+id);
    item.append(ticketDetails.trigger(id,link.href),ticketSentiment(id),ticketStatus(id),link);
    return item;
  }));
  $('#status').hidden=visible.length>0;
  $('#status').textContent=ids.length?'No tickets match this view.':'Your queue is empty. Open a ticket and choose Add to queue.';
  $('#summary').textContent=visible.length+' of '+ids.length+' tickets  ·  Saved locally';
  $('#clear').disabled=!ids.length;
  $('.office-caption').lastChild.textContent=processing?' Processing '+processing+(processing===1?' ticket':' tickets'):' Ready when you are';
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
    sentiments.clear();
    for(const row of rows)sentiments.set(row.id,row.sentiment);
    connected=true;
    const saved=Object.fromEntries(rows.map(row=>['state:'+row.id,row.state]));
    if(request!==serial)return;
    ids=rows.map(row=>row.id);states=saved;
    render();
    ticketDetails.changed(ids,rows);
  }catch{connected=false;error('Poko is disconnected. Check the local bridge and refresh.');}
}
let historyVersion=0,historyEntries;
async function refreshFeedback(){
  const request=++historyVersion;
  const list=$('#feedback-list'),notice=$('#history p');
  try{
    const result=await chrome.runtime.sendMessage({type:'feedback'});
    if(!result?.ok)throw Error();
    if(request!==historyVersion)return;
    const entries=JSON.stringify(result.entries);
    if(entries===historyEntries)return;
    historyEntries=entries;
    list.replaceChildren(...result.entries.map(feedbackRow));
    syncHistoryButtons();
    notice.textContent='No saved feedback yet.';
    notice.hidden=result.entries.length>0;
  }catch{
    if(request!==historyVersion)return;
    historyEntries=null;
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
  $('.table-toolbar').hidden=page!=='tickets';
  $('#inbox').hidden=page==='feedback'||page==='settings';
  $('#settings').hidden=page!=='settings';
  if(page==='settings')refreshSettings();
  $('#history').hidden=page!=='feedback';
  if(page==='feedback')refreshFeedback();
  $('#heading').textContent=page==='overview'?'Inbox':'Tickets';
  document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash==='#'+page));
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
  const panel=$('.office-interior');
  panel.hidden=!panel.hidden;
  $('#fold').setAttribute('aria-label',panel.hidden?'Show office':'Collapse office');
};
$('#large').onclick=()=>{
  if($('.office-interior').hidden)$('#fold').click();
  const large=$('.office-window').classList.toggle('large');
  $('#large').setAttribute('aria-label',large?'Restore office':'Enlarge office');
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
chrome.storage.onChanged.addListener(()=>{refresh();if(!$('#history').hidden)refreshFeedback();});
navigate();refresh();
setInterval(()=>{
  if(document.hidden)return;
  refresh();
  if(!$('#history').hidden)refreshFeedback();
},3000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
