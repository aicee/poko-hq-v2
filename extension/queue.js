const $ = selector => document.querySelector(selector);
// Preserve the stored codes. The Tickets filters define the labels and display order.
const labels = new Map(Array.from(
  document.querySelectorAll('.tabs [data-filter]:not([data-filter="all"])'),
  button => [Number(button.dataset.filter),button.textContent]
));
const search = $('input[type=search]');
const origin = 'http://127.0.0.1:4318';
// Read the browser's local clock, including after sleep or a time-zone change.
function updateGreeting() {
  const now = new Date();
  const hour = now.getHours();
  const period = hour < 5 || hour >= 18 ? 'evening' : hour < 12 ? 'morning' : 'afternoon';
  const greeting = $('.greeting');
  if (greeting.dataset.period !== period) {
    greeting.dataset.period = period;
    $('#salutation').textContent = 'Good';
    $('.greeting strong').textContent=period+'!';
  }
  const date = now.toLocaleDateString('en-US', {weekday:'short',month:'long',day:'numeric',year:'numeric'});
  if ($('.page-heading time').textContent !== date) $('.page-heading time').textContent = date;
}
updateGreeting();
setInterval(updateGreeting, 30000);
window.addEventListener('focus', updateGreeting);
document.addEventListener('visibilitychange', () => { if (!document.hidden) updateGreeting(); });
let ids=[], states={}, filter='all', serial=0;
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
const ticketDetails=createTicketDetails(labels,async id=>{
  const updatedKey='updated:'+id;
  const data=await chrome.storage.local.get(['ticketIds','reviews','rejections',updatedKey,'state:'+id]);
  if(!data.ticketIds?.includes(id))return null;
  const reviews=(data.reviews||[]).filter(item=>item.ticketId===id);
  const rejected=(data.rejections||[]).filter(item=>item.ticketId===id);
  const last=reviews.at(-1);
  const current=last&&!rejected.some(entry=>entry.reviewId===last.reviewId)?last:null;
  const feedback=reviews.filter(item=>item!==current).reverse().map(item=>({
    reviewId:item.reviewId,draft:item.suggestedCustomerReply,feedback:rejected.find(entry=>entry.reviewId===item.reviewId)?.feedback
  })).filter(entry=>entry.feedback!=='');
  return {id,revision:data[updatedKey]??null,state:data['state:'+id]===3?3:stateOf(id),issue:last?.issue,sentiment:last?.sentiment,
    draft:current?.suggestedCustomerReply,confidence:current?.confidenceInReply,
    reason:current?.whyConfidentOrNot,updated:data[updatedKey],feedback};
},refresh);
const helperURL=id=>origin+'/all?id='+encodeURIComponent(id);
const feedbackDate=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'});
function feedbackRow(id,feedback,created){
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
  item.append(comment,date,make('strong',id),open);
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
}
function error(message){$('#status').hidden=false;$('#status').textContent=message;}
async function refresh(){
  const request=++serial;
  try{
    const result=await chrome.runtime.sendMessage({type:'list'});
    if(!result?.ok)throw Error();
    const saved=await chrome.storage.local.get(result.ids.map(id=>'state:'+id));
    const derived=new Set();
    const {reviews=[],rejections=[]}=await chrome.storage.local.get(['reviews','rejections']);
    if(request!==serial)return;
    const comments=rejections.filter(r=>r.feedback).reverse();
    $('#feedback-list').replaceChildren(...comments.map(r=>feedbackRow(r.ticketId,r.feedback,r.created)));
    $('#history p').textContent='No saved feedback yet.';
    $('#history p').hidden=comments.length>0;
    sentiments.clear();
    for(const review of reviews){
      sentiments.set(review.ticketId,review.sentiment);
      const key='state:'+review.ticketId;
      if(!Object.hasOwn(saved,key)||derived.has(key)){
        saved[key]=rejections.some(r=>r.reviewId===review.reviewId)?5:1;
        derived.add(key);
      }
    }
    if(request!==serial)return;
    ids=result.ids;states=saved;
    render();
    ticketDetails.changed(ids);
  }catch{error('Local queue unavailable. Use Refresh to try again.');}
}
function navigate(){
  const key=location.hash.slice(1);
  const page=['tickets','feedback'].includes(key)?key:'overview';
  const title={tickets:'Tickets',feedback:'Feedback History',overview:'Overview'}[page];
  $('#crumb').textContent=title;
  $('#overview').hidden=page!=='overview';
  $('#see-all').hidden=page!=='overview';
  $('.table-toolbar').hidden=page!=='tickets';
  $('#inbox').hidden=page==='feedback';
  $('#history').hidden=page!=='feedback';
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
  if(!confirm('Clear all tickets and local status labels from this queue?'))return;
  $('#clear').disabled=true;
  try{
    await chrome.storage.local.set({ticketIds:[]});
    await chrome.storage.local.remove(ids.flatMap(id=>['state:'+id,'updated:'+id]));
    filter='all';search.value='';await refresh();
  }catch{error('Could not clear queue. Refresh and try again.');$('#clear').disabled=false;}
};
$('#refresh').onclick=refresh;
chrome.storage.onChanged.addListener(refresh);
navigate();refresh();

document.querySelector('#review-file').onchange=async event=>{
  const status=document.querySelector('#import-status');
  try{
    const file=event.target.files[0];if(!file)return;
    if(file.size>100000)throw Error('Review file must be under 100 KB.');
    const review=JSON.parse(await file.text());
    const result=await chrome.runtime.sendMessage({type:'importReview',review});
    if(!result?.ok)throw Error(result?.error||'Import failed.');
    status.textContent='Review imported locally. Open its matching ticket to see it.';
  }catch(error){status.textContent=error.message;}
  finally{event.target.value='';}
};
