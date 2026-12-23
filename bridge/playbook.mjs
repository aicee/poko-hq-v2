import {createHash,randomUUID} from 'node:crypto';
import {constants,existsSync,openSync,closeSync,fstatSync,readFileSync,writeFileSync,renameSync,linkSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';

export const appDir=process.env.POKO_TEST_DIR || join(homedir(),'Library/Application Support/Poko HQ v2');
export const bookDir=process.env.POKO_TEST_DIR || join(import.meta.dirname,'..');
const header=readFileSync(new URL('./playbook-template.md',import.meta.url),'utf8').replaceAll('\r\n','\n');
const [title,...steps]=header.trimEnd().split('### ')[1].split('\n\n');
export const standingRule={title,steps};

// Only these protected headers used one Markdown bullet per rule.
const priorHeaders=new Set([
  '2acdb250cd90abba1a493cf1d1d7f17ea36387d36bb2978d29da90a026cc3b40',
  '1291d0b818d61c00b928ac384fa3b2b24ec077350732a7c0ab6cee32d4712799',
  '5f7bb51d5bb7acdbc01c74930018888efb0ec6f6b30c8cf0f836be5d7eb670d8'
]);
const dividerHeader='d0f27431e649154cf8c72350ff2e85b8ad306c4321dcee824d9d378f3195c87e';
const previousHeader='89b4491506d822d30231ae6c96afd9c4cbda3c8a641934e93b3735b1bb2136ad';
const invalid='Cannot access the Playbook. Check PLAYBOOK.md in Settings. Keep the Copilot guidance intact and number rules under each section (up to 12,000 characters total).';
const pathFor=dir=>join(dir,'PLAYBOOK.md');
const recoveryFor=dir=>join(dir,'PLAYBOOK.md.recovery');
export const needsRecovery=dir=>existsSync(recoveryFor(dir));

// Leave the old file in place as a backup. Never overwrite a transferred copy.
export function migratePlaybook(dir){
  if(dir===appDir)return;
  if(needsRecovery(appDir))throw Error('Resolve PLAYBOOK.md.recovery in ~/Library/Application Support/Poko HQ v2 before migrating.');
  if(!existsSync(pathFor(appDir)))return;
  const legacy=readBookFile(pathFor(appDir));
  const file=pathFor(dir);
  if(needsRecovery(dir))throw Error('Resolve PLAYBOOK.md.recovery in the project folder before migrating.');
  if(!existsSync(file))writeFileSync(file,legacy.body,{flag:'wx',mode:0o600});
  if(readBookFile(file).body!==legacy.body)
    throw Error('Two Playbooks differ. Compare the project copy with ~/Library/Application Support/Poko HQ v2/PLAYBOOK.md. Keep the merged project copy and rename the old file as a backup.');
}

export function initializePlaybook(db,dir){
  // Once activated, a missing project file must never resurrect a stale backup.
  if(db.prepare("SELECT 1 FROM metadata WHERE key='playbook-root'").get())return;
  migratePlaybook(dir);
  if(existsSync(pathFor(dir))||needsRecovery(dir))return;
  if(db.prepare("SELECT 1 FROM metadata WHERE key='playbook-created'").get())return;
  writeFileSync(pathFor(dir),header,{flag:'wx',mode:0o600});
}

const validText=text=>typeof text==='string'&&text.length<=12000&&!/[\x00-\x09\x0b-\x1f\x7f-\x9f\u2028\u2029]/.test(text);
export function validRule(text){
  return validText(text)&&!!text&&!text.startsWith('### ')&&parseRules(text)[0]===text;
}

function parseRules(text,legacy=false){
  if(!validText(text))throw Error(invalid);
  const rules=[];
  let block=[];
  function flush(){
    const rule=block.join('\n').trim();
    if(rule)rules.push(rule);
    block=[];
  }
  for(const line of text.split('\n')){
    const numbered=!legacy&&/^\d+\. +(.+)$/.exec(line);
    if(numbered){
      flush();
      block.push(numbered[1]);
    }else if(line.trim()==='---')flush();
    else if(line.trim().startsWith('### ')){
      flush();
      rules.push(line.trim());
    }else block.push(!legacy&&/^ +\d+\. /.test(line)?line.slice(1):line);
  }
  flush();
  return rules;
}

export function formatRules(rules){
  let number=0;
  return rules.map(rule=>{
    if(rule.startsWith('### ')){
      number=0;
      return rule;
    }
    // Keep numbered examples inside a rule from becoming separate rules.
    return ++number+'. '+rule.replace(/\n(?= *\d+\. )/g,'\n ');
  }).join('\n\n');
}

function render(text){
  return header+(text?'\n'+text+'\n':'');
}

export function readPlaybook(dir){
  if(needsRecovery(dir))throw Error('Check PLAYBOOK.md.recovery in Settings before continuing.');
  const file=pathFor(dir);
  const {version,text,rules,body,upgrade}=readBookFile(file);
  const book={version,text,rules};
  if(!upgrade)return book;
  // Upgrade under the same stale-edit protection as Save.
  if(!replaceBook(dir,version,body))throw Error(invalid);
  book.version=createHash('sha256').update(body).digest('hex');
  return book;
}

function readBookFile(file){
  let fd;
  try{
    fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
    const stat=fstatSync(fd);
    if(!stat.isFile()||stat.nlink!==1||stat.size>65536)throw Error();
    const raw=readFileSync(fd);
    const text=new TextDecoder('utf-8',{fatal:true}).decode(raw).replaceAll('\r\n','\n');
    const upgrade=!text.startsWith(header)&&text!==header.trimEnd();
    let end=header.length,bullets=false;
    if(upgrade){
      const divider=/^---(?:\n|$)/m.exec(text);
      if(divider&&createHash('sha256').update(text.slice(0,divider.index)+'---\n').digest('hex')===dividerHeader){
        end=divider.index+divider[0].length;
      }else{
        const boundary=/^## Approved rules(?:\n|$)/m.exec(text);
        if(!boundary)throw Error();
        end=boundary.index+boundary[0].length;
        const hash=createHash('sha256').update(text.slice(0,end).replace(/\n?$/,'\n')).digest('hex');
        bullets=priorHeaders.has(hash);
        if(!bullets&&hash!==previousHeader)throw Error();
      }
    }
    let content=text.slice(end).replace(/^\n/,'').replace(/\n$/,'');
    if(bullets){
      const rows=content.split('\n').filter(line=>line.trim());
      if(rows.some(line=>!/^(?:-\s+|### )\S/.test(line)))throw Error();
      const entries=rows.map(line=>line.replace(/^-\s+/,'').trim());
      if(entries.includes('---'))throw Error(invalid);
      content=formatRules(entries);
    }else if(upgrade)content=formatRules(parseRules(content,true));
    const rules=parseRules(content);
    return {version:createHash('sha256').update(raw).digest('hex'),text:content,rules,body:render(content),upgrade};
  }catch{
    throw Error(invalid);
  }finally{if(fd!==undefined)closeSync(fd);}
}

// Publish a complete file only if an editor hasn't already put another one there.
function linkIfAbsent(source,file){
  try{linkSync(source,file);return true;}
  catch(error){if(error.code==='EEXIST')return false;throw error;}
}

// Called under the queue's write lock. An older editor must never replace a newer file.
export function savePlaybook(dir,version,text){
  if(typeof text!=='string')throw Error(invalid);
  text=text.replaceAll('\r\n','\n');
  parseRules(text);
  const body=render(text);
  if(Buffer.byteLength(body)>65536)throw Error(invalid);
  return replaceBook(dir,version,body);
}

function replaceBook(dir,version,body){
  const file=pathFor(dir);
  const previous=recoveryFor(dir);
  const temp=file+'.'+randomUUID();
  writeFileSync(temp,body,{flag:'wx',mode:0o600});
  try{
    if(needsRecovery(dir)||readBookFile(file).version!==version)return false;
    // External editors do not take the SQLite lock. Check the exact file we displaced.
    renameSync(file,previous);
    let installed=false;
    try{
      if(readBookFile(previous).version!==version)return false;
      installed=linkIfAbsent(temp,file);
      return installed;
    }finally{
      // Keep both versions for recovery if a second writer also prevents rollback.
      if(installed||linkIfAbsent(previous,file))unlinkSync(previous);
    }
  }finally{
    try{unlinkSync(temp);}catch(error){if(error.code!=='ENOENT')throw error;}
  }
}
