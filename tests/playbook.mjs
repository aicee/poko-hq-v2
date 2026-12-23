import assert from 'node:assert/strict';
import {execFile,execFileSync} from 'node:child_process';
import {promisify} from 'node:util';
import fs,{mkdtempSync,readFileSync,writeFileSync,rmSync,renameSync,symlinkSync,unlinkSync,statSync} from 'node:fs';
import {syncBuiltinESMExports} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';

const temp=mkdtempSync(join(tmpdir(),'poko-playbook-'));
process.env.POKO_TEST_DIR=temp;
const file=join(temp,'PLAYBOOK.md');
const command=join(import.meta.dirname,'../bridge/poko.mjs');
const cli=(...args)=>JSON.parse(execFileSync(process.execPath,[command,...args],{stdio:'pipe',encoding:'utf8'}));
const claim=()=>cli('claim').ticket;
const release=ticket=>cli('release',ticket.id,ticket.token);
const claimAsync=async()=>JSON.parse((await promisify(execFile)(process.execPath,[command,'claim'])).stdout).ticket;
try{
  const {execute}=await import('../bridge/store.mjs');
  const {savePlaybook}=await import('../bridge/playbook.mjs');
  const view=()=>execute({type:'playbook'}).settings;
  const save=(text,version=view().book.version)=>savePlaybook(temp,version,text);
  const add=id=>execute({type:'add',id});
  assert.deepEqual(view().book.rules,[]);
  assert.equal(statSync(file).mode&0o777,0o600);
  const initial=view();
  assert.throws(()=>execute({type:'playbook'},true));
  assert.throws(()=>execute({type:'setPlaybookMode',mode:'auto',revision:initial.revision},true));
  assert.throws(()=>execute({type:'claim'}));
  assert.throws(()=>save('x'.repeat(12001)));
  // Simulate an external editor saving after the bridge's last version check.
  const rename=fs.renameSync;
  const original=readFileSync(file,'utf8');
  try{
    fs.renameSync=(from,to)=>{
      writeFileSync(file,original+'External edit.\n');
      return rename(from,to);
    };
    syncBuiltinESMExports();
    assert.equal(save('Stale edit.',initial.book.version),false);
    assert.deepEqual(view().book.rules,['External edit.']);
    fs.renameSync=(from,to)=>{
      rename(from,to);
      writeFileSync(file,original+'Second edit.\n',{flag:'wx'});
    };
    syncBuiltinESMExports();
    assert.equal(save('Another stale edit.'),false);
    assert.equal(view().recovery,true);
    assert.equal(view().book,null);
    assert.equal(readFileSync(file,'utf8'),original+'Second edit.\n');
    assert.equal(readFileSync(file+'.recovery','utf8'),original+'External edit.\n');
    unlinkSync(file+'.recovery');
  }finally{
    fs.renameSync=rename;
    syncBuiltinESMExports();
  }
  save('');
  console.log('PASS: overlapping edits preserve external wording and report recoverable conflicts');
  assert.equal(claim(),null);
  add('FICTION-A');
  const empty=claim();
  assert.deepEqual(empty.playbook.rules,[]);
  assert.deepEqual(empty.standingRule,view().standingRule);
  const instructions=readFileSync(join(import.meta.dirname,'../AGENTS.md'),'utf8');
  assert.match(instructions,/Ask Copilot about this ticket…/);
  assert.match(instructions,/Give the AI a turn/);
  assert.match(instructions,/ticket.standingRule/);
  for(const step of empty.standingRule.steps)assert(!instructions.includes(step));
  assert.match(empty.standingRule.steps[2],/Copilot unavailable/);
  assert.match(empty.standingRule.steps[0],/most drafts and revisions.*Pocket product facts or policies.*Skip it.*wording-only/);
  assert(!JSON.stringify(cli('list')).includes('Copilot'));
  release(empty);
  const spaced='\n### Formatting\n\nOne\n\n\nTwo\n';
  save(spaced);
  assert.equal(view().book.text,spaced);
  writeFileSync(file,readFileSync(file,'utf8').replaceAll('\n','\r\n'));
  assert.equal(view().book.text,spaced);
  assert.deepEqual(view().book.rules,['### Formatting','One\n\n\nTwo']);
  const paragraphs='First line\nNext line\n\nAn inline --- stays.\n- Keep this bullet.';
  save('---\n'+paragraphs+'\n  ---  \n---\nSecond rule\n---');
  assert.deepEqual(view().book.rules,[paragraphs,'Second rule']);
  const split=claim();
  assert.deepEqual(split.playbook.rules,[paragraphs,'Second rule']);
  release(split);
  const rule='Fictional guidance, Ω.';
  save(rule);
  assert.equal(save('Stale rule',initial.book.version),false);
  assert.deepEqual(view().book.rules,[rule]);
  assert(!JSON.stringify(cli('list')).includes(rule));
  assert(!JSON.stringify(cli('show','FICTION-A')).includes(rule));
  assert(!JSON.stringify(execute({type:'status',id:'FICTION-A'})).includes(rule));

  const db=new DatabaseSync(join(temp,'queue.sqlite'));
  db.exec("CREATE TRIGGER fail_claim BEFORE UPDATE OF state ON tickets WHEN new.state=4 BEGIN SELECT RAISE(ABORT,'fixture failure'); END;");
  assert.throws(claim);
  db.exec('DROP TRIGGER fail_claim');
  db.close();
  add('FICTION-B');
  const simultaneous=await Promise.all([claimAsync(),claimAsync()]);
  assert.equal(new Set(simultaneous.map(t=>t.id)).size,2);
  assert(simultaneous.every(t=>t.playbook.rules[0]===rule));
  simultaneous.forEach(release);
  const retry=claim();
  assert.deepEqual(retry.playbook.rules,[rule]);
  release(retry);
  console.log('PASS: empty queue/file, stale edits, atomic rollback and simultaneous claims with the latest rules');

  // Historical fixture only. Check the upgrade.
  const oldHeader="# Poko HQ playbook\n\n## Always on\n\n### Check Helper Copilot before drafting\n\nBefore every authorized reply draft or revision, open Copilot beside Details on the matching queued ticket. Use “Ask Copilot about this ticket…” for a brief, ticket-specific question, especially about Pocket products and policies. Ask for supporting documentation or evidence and any uncertainty. Keep raw messages, personal data and secrets out of your question.\n\nTreat the response as a reference. Check it against the ticket and current approved sources. If Copilot is unavailable, record that in the local finding. Flag unverified facts and leave unsupported claims or promises out of the reply.\n\nWrite the final draft yourself in Aicee’s warm, natural, concise support voice. Do not copy Copilot’s wording. Only the sidebar question is authorized. Never use “Give the AI a turn”, enable AI replies, type in the customer composer, send, add notes, change status or clear Copilot chats.\n\n## Approved rules\n";
  const tail='\r\n-  '+rule+'  \r\n';
  const dividerHeader=original.replace('## Approved rules','Separate approved rules with `---` on its own line. Blank lines keep paragraphs together within a rule.\n\n## Approved rules')+'\n---\n';
  const previous=dividerHeader.replace('## Approved rules','## Drafting guidance')
    .replace('### 1. ','### ').replace(/^1\.[1-4] /gm,'').replace(/---\n$/,'## Approved rules\n');
  const saved='First paragraph.\n\nSecond paragraph.\n\n---\n\n### Writing\n\nAnother rule.';
  const numbered='1. First paragraph.\n\nSecond paragraph.\n\n### Writing\n\n1. Another rule.';
  for(const prefix of [previous,dividerHeader]){
    writeFileSync(file,prefix+'\n'+saved+'\n');
    assert.equal(view().book.text,numbered);
    assert.equal(readFileSync(file,'utf8'),original+'\n'+numbered+'\n');
  }
  const damaged=original.replace('1.3 ','1.5 ');
  writeFileSync(file,damaged);
  assert.equal(view().book,null);
  assert.equal(readFileSync(file,'utf8'),damaged);
  const bulletHeader=previous.replace(/^Separate approved rules .*\n\n/m,'');
  writeFileSync(file,bulletHeader+'\n- One\n\n- Two\n### Section\n- Three\n');
  assert.deepEqual(view().book.rules,['One','Two','### Section','Three']);
  assert.equal(view().book.text,'1. One\n\n2. Two\n\n### Section\n\n1. Three');
  const legacy=oldHeader.replaceAll('\n','\r\n')+tail;
  const unknown=legacy.replace('Check Helper Copilot','Custom header');
  writeFileSync(file,unknown);
  assert.equal(view().book,null);
  assert.equal(readFileSync(file,'utf8'),unknown);
  writeFileSync(file,legacy);
  const migrated=view();
  assert.deepEqual(migrated.book.rules,[rule]);
  assert.equal(readFileSync(file,'utf8'),original+'\n1. '+rule+'\n');
  assert.equal(view().book.version,migrated.book.version);
  assert(!fs.existsSync(file+'.recovery'));
  writeFileSync(file,oldHeader+tail);
  const active=claim();
  assert.equal(readFileSync(file,'utf8'),original+'\n1. '+rule+'\n');
  console.log('PASS: Settings and claims upgrade the exact prior guidance once, preserving personal rules');
  assert.deepEqual(active.playbook.rules,[rule]);
  const id=active.id;
  const report={issue:'Fictional change',sentiment:'Neutral',finding:'Fixture only.',draft:'Hello!',confidence:'High',reason:'Verified locally.'};
  execute({type:'finish',id,token:active.token,state:1,...report},true);
  const bar=execute({type:'status',id});
  const feedback='Only for fictional ticket A.';
  execute({type:'reject',id,revision:bar.revision,reviewId:bar.review.reviewId,feedback});
  const other=claim();
  assert(!JSON.stringify(other).includes(feedback));
  assert.deepEqual(other.standingRule,empty.standingRule);
  assert.deepEqual(other.playbook,{rules:[rule]});
  assert(!readFileSync(file,'utf8').includes(feedback));
  for(const request of [{type:'list'},{type:'details',id},{type:'status',id},{type:'feedback'}]){
    assert(!JSON.stringify(execute(request)).includes(rule));
  }
  assert(!JSON.stringify(view()).includes(feedback));
  release(other);
  const otherDir=join(temp,'other-mac-user');
  const isolated=JSON.parse(execFileSync(process.execPath,[command,'claim'],{env:{...process.env,POKO_TEST_DIR:otherDir}}));
  assert.equal(isolated.ticket,null);
  console.log('PASS: automatic context on multiple claims, feedback isolation, no rules in ticket views or other stores');

  const external=join(temp,'external.md');
  renameSync(file,external);
  symlinkSync(external,file);
  assert.equal(view().book,null);
  assert.throws(claim);
  assert.throws(()=>save('overwrite',initial.book.version));
  assert.equal(cli('list').rows.find(r=>r.id===other.id).state,0);
  unlinkSync(file);
  writeFileSync(file,'# Incorrect heading\n- Not approved');
  assert.throws(claim);
  assert.throws(()=>cli('begin'),/cannot access the Playbook/);
  unlinkSync(file);
  assert.throws(claim);
  assert(!fs.existsSync(file));
  renameSync(external,file);
  assert.deepEqual(view().book.rules,[rule]);
  execute({type:'clear',revision:execute({type:'list'}).rows.map(r=>r.revision)});
  assert.deepEqual(view().book.rules,[rule]);
  assert.equal(claim(),null);
  assert(save(''));
  assert.deepEqual(view().book.rules,[]);
  assert(readFileSync(file,'utf8').includes(empty.standingRule.steps[0]));
  console.log('PASS: standing guidance and saved Playbook are both included');
  console.log('PASS: unreadable and linked files fail safely, clearing tickets preserves playbook');
}finally{
  rmSync(temp,{recursive:true,force:true});
}
