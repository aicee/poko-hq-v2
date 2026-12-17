importScripts('ticket.js');
let operations = Promise.resolve();
const validId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
function validateReview(value) {
  const keys=['ticketId','reviewId','suggestedCustomerReply','confidenceInReply','whyConfidentOrNot','issue','sentiment'];
  if (!value || Object.keys(value).length!==keys.length || keys.some(k=>!Object.hasOwn(value,k))) throw Error('Use the documented review fields, including both issue and sentiment.');
  if (!validId(value.ticketId)||!validId(value.reviewId)) throw Error('Invalid ticket or review ID.');
  for(const key of keys.slice(2)) if(typeof value[key]!=='string'||!value[key].trim()||value[key].length>20000) throw Error('Review fields must be nonempty plain text, at most 20,000 characters.');
  if(value.issue.length>600||value.sentiment.length>200)throw Error('Use up to 600 characters for issue and 200 for sentiment.');
  return Object.fromEntries(keys.map(k=>[k,value[k]]));
}
async function handle(message, sender) {
  const ownPage = sender.url?.split('#',1)[0] === chrome.runtime.getURL('queue.html');
  const ticket = sender.tab && pokoTicket(sender.tab.url);
  if (!ownPage && !ticket) throw Error('Unsupported ticket view.');
  if (message.type === 'open' && ticket) {await chrome.tabs.create({url:chrome.runtime.getURL('queue.html')});return {ok:true};}
  const {ticketIds=[],reviews=[],rejections=[]}=await chrome.storage.local.get(['ticketIds','reviews','rejections']);
  if(!Array.isArray(ticketIds)||ticketIds.some(id=>!validId(id))||!Array.isArray(reviews)||!Array.isArray(rejections)) throw Error('Invalid local storage.');
  if(message.type==='importReview') {
    if(!ownPage) throw Error('Use the local queue import.');
    const review=validateReview(message.review);
    if(!ticketIds.includes(review.ticketId)) throw Error('Queue this ticket before importing a review.');
    if(reviews.some(r=>r.reviewId===review.reviewId)) throw Error('Review ID already exists. Use a new review ID for a revision.');
    await chrome.storage.local.set({reviews:[...reviews,review],['updated:'+review.ticketId]:Date.now()});return {ok:true};
  }
  if(message.type==='list') {
    if(!ownPage) throw Error('Queue page required.');
    return {ok:true,ids:ticketIds};
  }
  if(!['status','add','authorizeInsert','reject'].includes(message.type)||!ticket||message.id!==ticket) throw Error('Ticket changed. Try again on the matching ticket.');
  const duplicate=ticketIds.includes(ticket);
  if(message.type==='add'&&!duplicate) await chrome.storage.local.set({ticketIds:[...ticketIds,ticket],['updated:'+ticket]:Date.now()});
  const review=duplicate ? reviews.findLast(r=>r.ticketId===ticket) : null;
  const rejection=review && rejections.find(r=>r.ticketId===ticket&&r.reviewId===review.reviewId);
  if(['authorizeInsert','reject'].includes(message.type)) {
    if(!review||review.reviewId!==message.reviewId) throw Error('Review changed. Use the latest review.');
    if(rejection) throw Error('This review was rejected. Wait for a new review.');
    if(message.type==='reject') {
      if(typeof message.feedback!=='string'||!message.feedback.trim()||message.feedback.length>20000) throw Error('Enter feedback (up to 20,000 characters).');
      await chrome.storage.local.set({['updated:'+ticket]:Date.now(),rejections:[...rejections,{ticketId:ticket,reviewId:review.reviewId,rejected:true,feedback:message.feedback}]});
    }
  }
  return {ok:true,queued:message.type==='add'||duplicate,duplicate,review:review||null,rejected:!!rejection};
}
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  operations=operations.catch(()=>{}).then(()=>handle(message,sender));
  operations.then(respond,error=>respond({ok:false,error:error.message||'Local queue unavailable. Try again.'}));return true;
});
chrome.action.onClicked.addListener(()=>chrome.tabs.create({url:chrome.runtime.getURL('queue.html')}));
