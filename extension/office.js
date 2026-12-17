import {createOffice,duration} from './office-art.js';

const canvas=document.querySelector('canvas.office');
const toggle=document.querySelector('#office-motion');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const draw=createOffice(canvas);
let visible=false,paused=reduce.matches,elapsed=0,start=0,timer=null;

function tick(){
  draw(elapsed+performance.now()-start);
}
function sync(){
  const run=visible&&!document.hidden&&!paused;
  if(!run && timer!==null){
    elapsed=(elapsed+performance.now()-start)%duration;
    clearInterval(timer);
    timer=null;
  }else if(run && timer===null){
    start=performance.now();
    timer=setInterval(tick,1000/12);
  }
  toggle.title=paused?'Play office animation':'Pause office animation';
  toggle.setAttribute('aria-label',toggle.title);
  toggle.querySelector('path').setAttribute('d',paused?'M4 2L13 8L4 14Z':'M3 3H6V13H3ZM10 3H13V13H10Z');
}
toggle.addEventListener('click',()=>{paused=!paused;sync();});
reduce.addEventListener('change',()=>{
  paused=reduce.matches;
  sync();
  if(paused){elapsed=0;draw(0);}
});
document.addEventListener('visibilitychange',sync);
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync();}).observe(canvas);
draw(0);
sync();
