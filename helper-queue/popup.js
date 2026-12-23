watchTheme(daybook=>{
  document.body.classList.toggle('daybook',daybook);
  document.body.classList.remove('theme-pending');
});
const processButton=document.querySelector('#process');
const openButton=document.querySelector('#open');
const notice=document.querySelector('#status');
const audio=new AudioContext();
const gain=audio.createGain();
gain.gain.value=.5;
gain.connect(audio.destination);
const samples=fetch('sounds/hi75-soft.mp3')
  .then(response=>response.arrayBuffer())
  .then(bytes=>audio.decodeAudioData(bytes))
  .catch(()=>null);
async function playButton(release){
  await audio.resume();
  const buffer=await samples;
  if(!buffer)return;
  const source=audio.createBufferSource();
  source.buffer=buffer;
  source.connect(gain);
  // Button Sounds 1.0.2 stores seven pairs at whole seconds, with releases 200 ms later.
  const start=1+Math.floor(Math.random()*7);
  source.start(0,start+(release ? 0.2 : 0),release ? 0.79 : 0.19);
}
for(const button of [processButton,openButton]){
  button.onpointerdown=event=>{
    if(!button.disabled&&event.button===0&&event.isPrimary)playButton(false);
  };
  button.onkeydown=event=>{
    if(!event.repeat&&['Enter',' '].includes(event.key))playButton(false);
  };
  button.addEventListener('click',()=>playButton(true));
}
async function hasQueuedTickets(){
  try{
    const result=await chrome.runtime.sendNativeMessage('org.poko.queue',{type:'list'});
    if(!result?.ok)throw Error();
    return result.rows.some(row=>row.state===0);
  }catch{
    notice.textContent='Could not check the queue. Check the local Poko bridge.';
    return false;
  }
}
openButton.onclick=async()=>{
  // Switching tabs closes the popup and cuts off its release sound.
  const release=new Promise(resolve=>setTimeout(resolve,90));
  const url=chrome.runtime.getURL('queue.html');
  const [tab]=await chrome.tabs.query({url:url+'*',currentWindow:true});
  await release;
  if(tab)await chrome.tabs.update(tab.id,{active:true});
  else await chrome.tabs.create({url});
  window.close();
};
hasQueuedTickets().then(available=>{processButton.disabled=!available;});
processButton.onclick=requestProcessing;
async function requestProcessing(){
  processButton.disabled=true;
  notice.textContent='';
  if(!await hasQueuedTickets())return;
  notice.textContent='Sending request…';
  try{
    const result=await chrome.runtime.sendNativeMessage('org.poko.queue',{type:'queue.ready'});
    if(result.ok){
      notice.textContent='Request delivered. Check your Dot for progress.';
      return;
    }
    notice.textContent=result.error||'Could not confirm delivery. Check the event server.';
  }catch{
    notice.textContent='Check the local Poko bridge and try again.';
  }
  processButton.disabled=!await hasQueuedTickets();
}
