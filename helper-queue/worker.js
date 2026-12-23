importScripts('ticket.js');
const queueURL = chrome.runtime.getURL('queue.html');
const openQueue = () => chrome.tabs.create({url:queueURL});
async function native(request){
  const result=await chrome.runtime.sendNativeMessage('org.poko.queue',request);
  if(!result?.ok)throw Error('Local queue unavailable');
  return result;
}
let initialized=false;
async function handle(message,sender){
  const dashboard=sender.id===chrome.runtime.id&&sender.frameId===0&&sender.url?.split('#')[0]===queueURL;
  const id=pokoTicket(sender.tab?.url);
  const type=message.type;
  if(dashboard){
    if(!['list','clear','removeTicket','completeTicket','removeFeedback','feedback','details','profile','playbook','decideSuggestion'].includes(type))throw Error();
  }else{
    if(!id||sender.frameId!==0||message.id!==id||!['add','status','open','authorizeInsert','reject','completeTicket'].includes(type))throw Error();
    if(type==='open'){await openQueue();return {ok:true};}
  }
  if(!initialized){
    const stored=await chrome.storage.local.get(null);
    const legacy=(stored.ticketIds||[]).map(id=>({id,state:stored['state:'+id]??0}));
    await native({type:'migrate',legacy});
    if(legacy.length)await chrome.storage.local.remove(['ticketIds',...legacy.map(r=>'state:'+r.id)]);
    initialized=true;
  }
  const request={type,id};
  if(type==='add'||type==='status')request.subject=message.subject;
  if(type==='completeTicket')request.revision=message.revision;
  if(['authorizeInsert','reject'].includes(type)){
    request.revision=message.revision;
    request.reviewId=message.reviewId;
    if(type==='reject')request.feedback=message.feedback;
  }
  const result=await native(dashboard?message:request);
  if(['add','clear','removeTicket','completeTicket','removeFeedback','reject'].includes(type))await chrome.storage.local.set({changed:crypto.randomUUID()}).catch(()=>{});
  return result;
}
// Serialize changes from simultaneous tabs and the queue page.
let pending = Promise.resolve();
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  pending = pending.then(()=>handle(message,sender)).then(respond,()=>respond({ok:false}));
  return true;
});
