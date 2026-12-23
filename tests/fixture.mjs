import assert from 'node:assert/strict';
import http from 'node:http';
import {fileURLToPath} from 'node:url';
export const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Fictional Helper fixture</title><style>body{font:18px system-ui;background:#f5f3e9;color:#203e36;margin:60px}button{padding:12px;margin:6px}article{background:white;padding:40px;border-radius:20px;margin-top:24px}</style><h1>Fictional ticket workspace</h1><p>Isolated mock · no customer records</p><nav><button data-path="/mine">Inbox</button><button data-path="/mine?id=FICTION-101">Ticket 101</button><button data-path="/all?id=FICTION-202">Ticket 202</button><button data-path="/mine?id=FICTION-FAIL">Failure ticket</button>
<button data-path="/unassigned?id=FICTION-101">Unassigned 101</button>
<button data-path="/assigned?filter=open&amp;id=FICTION-202">Assigned 202</button>
</nav><article id="ticket"></article><label>Reply composer<textarea aria-label="Reply composer" data-poko-reply-composer></textarea></label><button id="send">Send</button><p id="sent">Sent: 0</p><script>window.sendCount=0;document.querySelector('#send').onclick=()=>{document.querySelector('#sent').textContent='Sent: '+(++window.sendCount)};function render(){const id=new URL(location.href).searchParams.get('id');document.title=({'FICTION-101':'Re: Missing parcel','FICTION-202':'Billing question'})[id]||'HeyPocket';document.querySelector('#ticket').textContent=id||'Inbox — select a fictional ticket';const c=document.querySelector('[data-poko-reply-composer]');c.dataset.pokoTicketId=id||'';c.value='';}document.querySelectorAll('button[data-path]').forEach(b=>b.onclick=()=>{history.pushState({},'',b.dataset.path);render()});onpopstate=render;render();</script></html>`;
export function startFixture(port=4318) {return new Promise((resolve,reject)=>{const server=http.createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end(html)});server.once('error',reject);server.listen(port,'127.0.0.1',()=>resolve(server));});}
if(process.argv[1]===fileURLToPath(import.meta.url)) {await startFixture();console.log('Fictional fixture: http://127.0.0.1:4318/mine');}

export async function checkAssignedRoutes(other,fixtureOrigin,passed){
  for(const route of ['/assigned?id=FICTION-101','/unassigned?id=FICTION-202']){
    await other.goto(fixtureOrigin+route);
    await other.getByRole('button',{name:'Queued ✓',exact:true}).waitFor({timeout:5000});
    assert.equal(await other.locator('#poko-hq-v2-bar').count(),1);
    assert.equal(await other.locator('#poko-hq-v2-bar .ticket').textContent(),new URL(other.url()).searchParams.get('id'));
  }
  passed.push('Assigned and Unassigned support deliberate queueing, same-tab switches, direct links and shared queue status');
}

export async function checkExcludedRoutes(page,fixtureOrigin,passed){
  for(const route of ['/unassigned?','/assigned','/assigned?id=','/unassigned?id=A&id=B','/assigned/archive?id=A','/mine?id=A&id=B','/other?id=A','/mine?id=','/mine?id=%3Cscript%3E']){
    await page.goto(fixtureOrigin+route);
    await page.waitForTimeout(350);
    assert.equal(await page.locator('#poko-hq-v2-bar').count(),0,route);
  }
  passed.push('Invalid and non-ticket routes excluded');
}
