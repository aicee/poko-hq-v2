import {createOffice} from './office-art.js';

// Keep the appearance samples independent of the user's tickets and selected theme.
const greeting=document.querySelector('.greeting');
for(const preview of document.querySelectorAll('#appearance .theme-preview')){
  const desktop=preview.classList.contains('preview-desktop');
  preview.innerHTML=`
    <span class="preview-nav"><b>▣ poko HQ</b><em>Overview</em><span>Tickets</span><span>Feedback History</span><span>Settings</span></span>
    <span class="preview-main">
      <span class="preview-greeting">${desktop?'poko_desktop / Overview':'Good afternoon!'}</span>
      ${desktop?'<span class="preview-title">▧ poko-chan’s office</span>':''}
      <span class="preview-room"><canvas width="320" height="112"></canvas><b>Good afternoon!</b></span>
      <span class="preview-tabs"><b>3 All tickets</b><span>1 Queued</span><span>1 Processing</span><span>1 Ready for review</span></span>
      <span class="preview-inbox"><b>Inbox</b>See all tickets →</span>
      <span class="preview-columns">TITLE<span>SENTIMENT</span><span>STATUS</span></span>
      <span class="preview-row"><b>Delivery update</b>Concerned<em>Ready for review</em></span>
      <span class="preview-row"><b>Change of address</b>Neutral<em>Processing</em></span>
      <span class="preview-row"><b>Billing question</b>—<em>Queued</em></span>
      ${desktop?'<span class="preview-footer">3 of 3 tickets · Saved locally</span>':''}
    </span>`;
  function paint(){
    const period=greeting.dataset.period||'afternoon';
    preview.querySelector(desktop?'.preview-room b':'.preview-greeting').textContent='Good '+period+'!';
    createOffice(preview.querySelector('canvas'),period==='evening')(0);
  }
  new MutationObserver(paint).observe(greeting,{attributeFilter:['data-period']});
  paint();
}
