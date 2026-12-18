import {execute} from './store.mjs';
import {readFileSync} from 'node:fs';
const [command,id,token,format,...extra]=process.argv.slice(2);
// Older agent instructions use "hold" for a blocker. Keep its reason for human review.
const states={ready:1,hold:1,release:0};
try{
  if(!['list','begin','learn','claim','show','ready','hold','release'].includes(command))throw Error('Use list, begin, learn --json, claim [through], show ID, ready ID TOKEN, or release ID TOKEN');
  if(extra.length || (format!==undefined && (format!=='--json'||command!=='ready')))throw Error('Use ready ID TOKEN --json for a rated finding');
  let request={type:command,id};
  if(['begin','claim'].includes(command)&&id!==undefined){
    if(token!==undefined||!/^\d+$/.test(id))throw Error('Supply the numeric feedback cutoff');
    request.through=Number(id);
  }
  if(command==='learn'){
    if(id!=='--json'||token!==undefined)throw Error('Use learn --json');
    let report;
    try{report=JSON.parse(readFileSync(0,'utf8'));}catch{throw Error('Invalid feedback JSON');}
    if(!report||Object.keys(report).length!==3)throw Error('Supply batch, through and decisions');
    request={type:'learn',batch:report.batch,through:report.through,decisions:report.decisions};
  }
  if(Object.hasOwn(states,command)){
    const input=command==='release'?'':readFileSync(0,'utf8').trim();
    request={type:'finish',id,token,state:states[command],finding:input};
    if(command==='ready'&&format!=='--json')throw Error('Use ready ID TOKEN --json with issue and sentiment.');
    if(command==='hold'){
      // Legacy blocked-access requests cannot establish the issue or customer tone.
      request.issue='Unclear';
      request.sentiment='Unclear';
    }
    if(format==='--json'){
      let report;
      try {report=JSON.parse(input);} catch {throw Error('Invalid finding JSON');}
      const keys=['finding','confidence','reason','issue','sentiment'];
      if(report&&Object.hasOwn(report,'draft'))keys.push('draft');
      if(!report||Object.keys(report).length!==keys.length||keys.some(k=>typeof report[k]!=='string')){
        throw Error('Use plain text for finding, confidence, reason, draft, issue and sentiment');
      }
      for(const key of keys)request[key]=report[key].trim();
    }
  }
  console.log(JSON.stringify(execute(request,true)));
}catch(e){console.error(e.message);process.exitCode=1;}
