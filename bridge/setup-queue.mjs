// Standalone so an existing installation can use this file without a project update.
import {readFileSync,existsSync,mkdirSync,writeFileSync,renameSync} from 'node:fs';
import {homedir,userInfo} from 'node:os';
import {join,dirname} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createInterface} from 'node:readline/promises';
import {setTimeout as delay} from 'node:timers/promises';

const app=join(homedir(),'Library/Application Support/Poko HQ v2');
const label='org.poko.hq.tunnel';
const agent=join(homedir(),'Library/LaunchAgents',label+'.plist');
const domain='gui/'+process.getuid();
const run=(command,args,input)=>spawnSync(command,args,{input,encoding:'utf8',timeout:5000});
const running=()=>run('/usr/bin/pgrep',['-u',String(process.getuid()),'-x','tunnel-client']).status===0;

export function subscription(folder){
  let sub;
  try{ sub=JSON.parse(readFileSync(join(folder,'queue-event.local.json'),'utf8')); }
  catch(error){ return error.code==='ENOENT'?'Missing':'Unreadable'; }
  if(!Number.isSafeInteger(sub?.expires)||!sub.id||!sub.secret||!sub.url)return 'Unreadable';
  return sub.expires>Date.now()?'Active':'Expired';
}

async function ready(){
  try{
    const base=readFileSync(join(app,'tunnel-health.url'),'utf8').trim();
    if(!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(base))return 'unknown';
    const response=await fetch(base+'/readyz',{redirect:'error',signal:AbortSignal.timeout(1500)});
    return response.ok?'ready':'not ready';
  }catch{ return 'unknown'; }
}

const target=domain+'/'+label;
const launcher=join(app,'run-poko');
const launch=(...args)=>run('/bin/launchctl',args).status===0;
const validId=id=>/^tunnel_[A-Za-z0-9_-]{8,}$/.test(id);

function newService(){
  const host=readFileSync(join(app,'chrome-host'),'utf8');
  const root=host.match(/'([^'\n]+)\/bridge\/native\.mjs'/)?.[1];
  const client=[join(app,'tunnel-client-0.0.23'),'/opt/homebrew/bin/tunnel-client','/usr/local/bin/tunnel-client']
    .find(file=>existsSync(file));
  if(!client||!root||!existsSync(join(root,'bridge/events.mjs'))||existsSync(launcher))return;
  return {Label:label,RunAtLoad:true,KeepAlive:true,ThrottleInterval:15,WorkingDirectory:root,
    ProgramArguments:[launcher],EnvironmentVariables:{POKO_CLIENT:client,PATH:dirname(process.execPath)+':/usr/bin:/bin'}};
}

const script=`#!/bin/zsh -f
set -eu
umask 077
app="$HOME/Library/Application Support/Poko HQ v2"
CONTROL_PLANE_API_KEY=$(/usr/bin/security find-generic-password -a "$(/usr/bin/id -un)" -s org.poko.hq.tunnel -w)
[[ -n "$CONTROL_PLANE_API_KEY" ]] || exit 1
export CONTROL_PLANE_API_KEY
exec "$POKO_CLIENT" run --control-plane.tunnel-id "$1" --control-plane.api-key env:CONTROL_PLANE_API_KEY \\
  --health.listen-addr 127.0.0.1:0 --health.url-file "$app/tunnel-health.url" \\
  --mcp.stdio-send-initialized-notification \\
  --mcp.command 'command=/usr/bin/env -u CONTROL_PLANE_API_KEY node bridge/events.mjs,channel=main'
`;

async function configure(terminal,yes){
  const existing=existsSync(agent);
  const config=existing?JSON.parse(run('/usr/bin/plutil',['-convert','json','-o','-',agent]).stdout||'null'):newService();
  if(!config||config.Label!==label||config.ProgramArguments?.[0]!==launcher||
     (existing&&(!existsSync(launcher)||!readFileSync(launcher,'utf8').includes('org.poko.hq.tunnel')))){
    console.log('Could not identify a compatible Poko service and tunnel client. Check the Poko installation and tunnel-client path. No changes made.');
    return false;
  }
  const loaded=launch('print',target);
  if(!loaded&&running()){
    console.log('A separate tunnel client is running. Stop it first if it is the Poko client, then rerun setup. No changes made.');
    return false;
  }
  const id=(await terminal.question('Tunnel ID (tunnel_…): ')).trim();
  if(!validId(id)){
    console.log('Expected a tunnel ID beginning with tunnel_. No changes made.');
    return false;
  }
  config.ProgramArguments=[launcher,id];
  const plist=run('/usr/bin/plutil',['-convert','xml1','-o','-','-'],JSON.stringify(config));
  if(plist.status!==0)throw Error('Could not prepare the login service.');
  if(!await yes('Save this ID, replace the Poko API key in Keychain and start Poko at login?'))return false;
  console.log('Enter the runtime API key at the hidden password prompt. Repeat it if asked.');
  // With -w last, macOS reads the secret from the terminal, never from argv.
  terminal.pause();
  process.stdin.setRawMode(false);
  let saved;
  try{
    saved=spawnSync('/usr/bin/security',['add-generic-password','-a',userInfo().username,'-s',label,'-U','-w'],{stdio:'inherit'});
  }finally{
    process.stdin.setRawMode(true);
    terminal.resume();
  }
  if(saved.status!==0)throw Error('Keychain did not save the API key. The service was not restarted.');
  mkdirSync(dirname(agent),{recursive:true});
  if(!existing)writeFileSync(launcher,script,{mode:0o700,flag:'wx'});
  const tmp=agent+'.'+process.pid;
  writeFileSync(tmp,plist.stdout,{mode:0o600,flag:'wx'});
  renameSync(tmp,agent);
  if(loaded&&!launch('bootout',target))throw Error('Credentials saved, but the old Poko service did not stop.');
  if(!launch('enable',target)||!launch('bootstrap',domain,agent))
    throw Error('Credentials saved, but the Poko service could not start. Rerun setup to retry.');
  for(let i=0;i<15;i++){
    await delay(1000);
    if(running()&&await ready()==='ready')return true;
  }
  console.log('Credentials saved. Poko readiness is unconfirmed. Check your tunnel ID and API key permissions before retrying.');
  return false;
}

async function setup(){
  console.log('Poko HQ · Process Queue setup on this Mac');
  if(!existsSync(join(app,'chrome-host'))){
    console.log('Chrome bridge not found. Run npm run setup in your Poko HQ folder first.');
    return;
  }
  const terminal=createInterface({input:process.stdin,output:process.stdout});
  const yes=async question=>/^y(es)?$/i.test((await terminal.question(question+' [y/N] ')).trim());
  try{
    if(process.stdin.isTTY&&process.stdout.isTTY&&await yes('Enter the tunnel ID and runtime API key again?')){
      if(!await configure(terminal,yes))return;
    }
    const state=subscription(app);
    console.log('Local Dot subscription · '+state);
    if(state==='Unreadable'){
      console.log('The subscription file could not be read. Leave it in place and check its permissions. Do not share its contents.');
      return;
    }
    if(!running()&&existsSync(agent)&&await yes('Start the existing Poko login service?')){
      const loaded=run('/bin/launchctl',['print',domain+'/'+label]).status===0;
      const start=run('/bin/launchctl',loaded?['kickstart',target]:['bootstrap',domain,agent]);
      if(start.status!==0)console.log('Could not start the saved login service.');
      for(let i=0;i<10&&!running();i++)await delay(500);
    }
    const client=running();
    const health=client?await ready():'unknown';
    console.log(client?'Tunnel client running · Poko readiness '+health:'No tunnel-client process found.');
    if(!client||health==='not ready'){
      console.log('Start your Poko tunnel on this Mac and rerun this script. If already running, check the tunnel client configuration and its access to bridge/events.mjs.');
      if(state!=='Active')return;
    }
    if(state==='Active'){
      console.log('This Mac already has a subscription. Check which Dot owns it before pressing Process Queue. Keep the tunnel running for renewals.');
      return;
    }
    const id=run('/usr/bin/plutil',['-extract','ProgramArguments.1','raw','-o','-',agent]).stdout?.trim();
    const suffix=/^tunnel_[a-zA-Z0-9_-]{8,}$/.test(id)?id.slice(-6):null;
    console.log('\n1. In https://chatgpt.com/plugins check that the Poko plugin uses this Mac’s private tunnel'+(suffix?' (saved ID ends in '+suffix+')':'')+' and lists queue.ready under Events.');
    console.log('If moving a tunnel, keep its previous Mac stopped and use the plugin linked to that tunnel.');
    const plugin=(await terminal.question('2. Enter the exact plugin name for this Mac [Poko HQ] ')).trim()||'Poko HQ';
    const prompt='Use only the plugin '+JSON.stringify(plugin)+'. Subscribe to queue.ready with empty arguments and renew the subscription automatically if supported. Confirm whether subscription succeeded. For the first event, acknowledge receipt only. Do not open or process tickets. If you cannot subscribe, tell me the exact error without credentials.';
    console.log('\n3. Send this to your Dot:\n\n'+prompt+'\n');
    if(await yes('Copy the message to your clipboard?')){
      if(run('/usr/bin/pbcopy',[],prompt).status!==0)console.log('Copy the message above manually.');
    }
    console.log('Waiting up to 5 minutes for a subscription on this Mac. Control-C stops waiting.');
    const end=Date.now()+300000;
    while(Date.now()<end){
      if(subscription(app)==='Active'){
        console.log('Subscription confirmed on this Mac. With a ticket queued, click Process Queue once and check for the Dot’s acknowledgment. This script has not started a review.');
        return;
      }
      await delay(2000);
    }
    console.log('No active subscription arrived here. Check the Dot’s error and compare the plugin’s tunnel ID with this Mac’s tunnel. A running client alone does not confirm a connection.');
  }finally{terminal.close();}
}

if(import.meta.main){
  if(process.platform!=='darwin')console.error('Run this script on the Mac with Poko HQ installed.');
  else try{await setup();}catch(error){
    console.error(error.code?'Setup failed ('+error.code+'). Check the local Poko files and permissions.':error.message);
    process.exitCode=1;
  }
}
