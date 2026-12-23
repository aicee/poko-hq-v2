import assert from 'node:assert/strict';
import {createHmac,randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'poko-events-'));
process.env.POKO_TEST_DIR=dir;
try{
  const {rpc,emitReady}=await import('../bridge/events.mjs');
  const key=randomBytes(32);
  const delivery={mode:'webhook',url:'https://example.openai.com/mock',secret:'whsec_'+key.toString('base64')};
  const params={name:'queue.ready',arguments:{},delivery};
  const received=[];
  async function mock(url,headers,body){
    assert.equal(url,delivery.url);
    const id=headers['webhook-id'];
    const signature=createHmac('sha256',key).update(id+'.'+headers['webhook-timestamp']+'.'+body).digest('base64');
    assert.equal(headers['webhook-signature'],'v1,'+signature);
    const data=JSON.parse(body);
    if(data.type==='verification')return {status:200,text:JSON.stringify({challenge:data.challenge})};
    assert.equal(data.name,'queue.ready');
    assert.equal(data.eventId,id);
    assert.deepEqual(data.data,{});
    received.push(id);
    return {status:received.length===1?503:204};
  }
  const call=(method,p=params,send=mock)=>rpc({id:1,method,params:p},send);
  assert.deepEqual((await call('initialize')).result.capabilities.events,{});
  assert.equal((await call('events/list')).result.events[0].name,params.name);
  const subscribe='events/subscribe';
  assert.equal((await call(subscribe,{...params,delivery:{...delivery,url:'https://127.0.0.1/'}})).error.code,-32602);
  assert.equal((await call(subscribe,params,async()=>({status:200,text:'{}'}))).error.code,-32015);
  assert.equal((await emitReady(mock)).ok,false);
  const sub=(await call(subscribe)).result;
  assert.ok(sub.id);
  assert.equal((await call(subscribe)).result.id,sub.id);
  assert.equal((await emitReady(mock)).ok,true);
  assert.equal(received.length,2);
  assert.equal(received[0],received[1]);
  for(let i=0;i<2;i++)assert.deepEqual(await call('events/unsubscribe'),{result:{}});
  assert.equal((await emitReady(mock)).ok,false);
  console.log('Queue event discovery, verification, refresh, signed retry and unsubscribe passed');
}finally{rmSync(dir,{recursive:true,force:true});}
