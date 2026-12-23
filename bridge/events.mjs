import {createHash,createHmac,randomUUID,timingSafeEqual} from 'node:crypto';
import {readFileSync,writeFileSync,renameSync,mkdirSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {request} from 'node:https';
import {lookup} from 'node:dns';
import {createInterface} from 'node:readline';
import {setTimeout as wait} from 'node:timers/promises';
import {appDir} from './playbook.mjs';

const file=join(appDir,'queue-event.local.json');
const schema={type:'object',properties:{},additionalProperties:false};
const event={name:'queue.ready',description:'The user clicked Process Queue in Poko HQ.',delivery:['webhook'],inputSchema:schema,payloadSchema:schema};
function current(){
  try{return JSON.parse(readFileSync(file,'utf8'));}
  catch(error){if(error.code!=='ENOENT')throw error;}
}

// Only use public IPv4 addresses on OpenAI domains, pinned at connection time.
function publicLookup(host,options,done){
  lookup(host,{family:4},(error,address)=>{
    if(error)return done(error);
    const [a,b]=address.split('.').map(Number);
    if([0,10,127].includes(a)||a>=224||a===100&&b>=64&&b<=127||a===169&&b===254||
      a===172&&b>=16&&b<=31||a===192&&[0,88,168].includes(b)||a===198&&[18,19,51].includes(b)||a===203&&b===0)
      return done(Error('Blocked address'));
    done(null,address,4);
  });
}
function post(url,headers,body){
  return new Promise((resolve,reject)=>{
    const req=request(url,{method:'POST',headers,agent:false,family:4,lookup:publicLookup,signal:AbortSignal.timeout(5000)},res=>{
      let text='';
      res.on('error',reject).setEncoding('utf8').on('data',chunk=>{
        text+=chunk;
        if(text.length>8192)res.destroy(Error('Oversized response'));
      }).on('end',()=>resolve({status:res.statusCode,text}));
    });
    req.on('error',reject).end(body);
  });
}
function send(sub,id,payload,transport){
  const body=JSON.stringify(payload);
  const time=String(Math.floor(Date.now()/1000));
  const signature=createHmac('sha256',Buffer.from(sub.secret.slice(6),'base64')).update([id,time,body].join('.')).digest('base64');
  return transport(sub.url,{'content-type':'application/json','webhook-id':id,'webhook-timestamp':time,
    'webhook-signature':'v1,'+signature,'X-MCP-Subscription-Id':sub.id},body);
}

export async function emitReady(transport=post){
  const sub=current();
  if(!sub||sub.expires<=Date.now())return {ok:false,error:'Connect your Dot to queue.ready in the Poko HQ plugin first.'};
  const payload={eventId:randomUUID(),name:event.name,timestamp:new Date().toISOString(),data:{},cursor:null};
  for(const delay of [0,500,1000]){
    if(delay)await wait(delay);
    if(current()?.id!==sub.id||sub.expires<=Date.now())break;
    const {status}=await send(sub,payload.eventId,payload,transport).catch(()=>({status:503}));
    if(status>=200&&status<300)return {ok:true};
    if(status<500&&status!==408&&status!==429)break;
  }
  return {ok:false,error:'Delivery unconfirmed. Check your Dot before retrying.'};
}

const fail=(code,message,data)=>({error:{code,message,data}});
export async function rpc({id,method,params={}},transport=post){
  if(id===undefined)return;
  const reply=result=>({result});
  if(method==='initialize')return reply({protocolVersion:['2025-11-25','2025-06-18','2025-03-26'].includes(params.protocolVersion)?params.protocolVersion:'2025-11-25',
    capabilities:{events:{},tools:{}},serverInfo:{name:'poko-hq',version:'1.0.0'}});
  if(method==='ping')return reply({});
  if(method==='tools/list')return reply({tools:[]});
  if(method==='events/list')return reply({events:[event]});
  if(!['events/subscribe','events/unsubscribe'].includes(method))return fail(-32601,'Unknown method');
  const {name,arguments:args={},delivery,ttlMs}=params;
  const {url,secret,mode}=delivery||{};
  if(name!==event.name||mode!=='webhook'||!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length||
    typeof url!=='string'||!URL.canParse(url))return fail(-32602,'Invalid subscription');
  const target=new URL(url);
  if(target.protocol!=='https:'||target.port||target.username||target.password||url.includes('#')||
    !/(^|\.)(openai\.com|chatgpt\.com)$/.test(target.hostname))return fail(-32602,'Unsupported callback origin');
  // One private tunnel per Mac and one active Dot. Never replace another subscriber.
  const key=createHash('sha256').update(event.name+' '+url).digest('hex');
  const existing=current();
  if(method==='events/unsubscribe'){
    if(existing?.id===key)rmSync(file);
    return reply({});
  }
  if(existing&&existing.expires>Date.now()&&existing.id!==key)return fail(-32602,'Unsubscribe the current Dot first');
  if(typeof secret!=='string'||!/^whsec_[A-Za-z0-9+/]{32,86}={0,2}$/.test(secret)||
    Buffer.from(secret.slice(6),'base64').toString('base64')!==secret.slice(6)||
    (ttlMs!=null&&(!Number.isSafeInteger(ttlMs)||ttlMs<=0)))return fail(-32602,'Invalid secret or lifetime');
  const sub={id:key,url,secret};
  const challenge=randomUUID();
  try{
    const {status,text}=await send(sub,randomUUID(),{type:'verification',challenge},transport);
    if(status<200||status>=300||!timingSafeEqual(Buffer.from(challenge),Buffer.from(JSON.parse(text).challenge)))throw Error();
  }catch{return fail(-32015,'Callback verification failed',{reason:'challenge_failed'});}
  sub.expires=Date.now()+Math.min(ttlMs??86400000,86400000);
  mkdirSync(appDir,{recursive:true,mode:0o700});
  const tmp=file+'.'+randomUUID();
  writeFileSync(tmp,JSON.stringify(sub),{mode:0o600,flag:'wx'});
  renameSync(tmp,file);
  return reply({id:key,refreshBefore:new Date(sub.expires).toISOString(),cursor:null,truncated:false});
}

if(import.meta.main){
  for await(const line of createInterface({input:process.stdin})){
    let msg,response;
    try{msg=JSON.parse(line);response=await rpc(msg);}
    catch{response=msg?fail(-32603,'Event server error'):fail(-32700,'Invalid JSON');}
    if(response)console.log(JSON.stringify({jsonrpc:'2.0',id:msg?.id??null,...response}));
  }
}
