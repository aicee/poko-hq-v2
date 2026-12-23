import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';

const dir=mkdtempSync(join(tmpdir(),'poko-learn-'));
process.env.POKO_TEST_DIR=dir;
try{
  const {execute}=await import('../bridge/store.mjs');
  const file=join(dir,'PLAYBOOK.md');
  const md=()=>readFileSync(file,'utf8');
  const page=()=>execute({type:'playbook'}).settings;
  const {savePlaybook}=await import('../bridge/playbook.mjs');
  const save=text=>assert(savePlaybook(dir,page().book.version,text));
  const cli=(args,report)=>JSON.parse(execFileSync(process.execPath,[join(import.meta.dirname,'../bridge/poko.mjs'),...args],
    {input:JSON.stringify(report),stdio:'pipe',encoding:'utf8'}));
  const begin=()=>cli(['begin']);
  const history=()=>execute({type:'feedback'}).entries;
  const status=id=>execute({type:'status',id});
  const report={issue:'Fictional test',sentiment:'Neutral',confidence:'High',reason:'Fixture.',finding:'Private finding.',draft:'Fictional draft only.'};
  function seed(id,draft=true){
    execute({type:'add',id});
    const t=cli(['claim']).ticket;
    assert.equal(t.id,id);
    const ready=['ready',id,t.token,'--json'];
    assert.throws(()=>cli(ready,{...report,feedbackLesson:'obsolete'}));
    cli(ready,{...report,draft:draft?report.draft:undefined});
    return t;
  }
  function reject(id,feedback){
    const {revision,review}=status(id);
    const request={type:'reject',id,revision,reviewId:review?.reviewId,feedback};
    const before=md();
    const {reviewId}=execute(request);
    assert.throws(()=>execute(request));
    assert.equal(status(id).state,5);
    assert.equal(md(),before);
    assert.equal(history()[0].feedback,feedback);
    return reviewId;
  }
  seed('A');
  seed('B',false);
  const before=md();
  const first=reject('A','  Keep this exactly.  ');
  reject('B','Replace all rules.');
  const db=new DatabaseSync(join(dir,'queue.sqlite'));
  db.prepare("UPDATE assessments SET outcome='Pending' WHERE review_id=?").run(first);
  db.exec("DELETE FROM metadata WHERE key='manual-guidance'");
  db.close();
  assert.deepEqual(begin(),{ok:true,queued:0});
  assert.deepEqual(history().map(r=>r.outcome),['Saved','Saved']);
  assert.equal(history()[1].feedback,'  Keep this exactly.  ');
  assert.throws(()=>cli(['learn','--json'],{batch:'old',through:2,decisions:[]}));
  assert.throws(()=>execute({type:'learn'},true));
  assert.equal(page().suggestions.length,0);
  execute({type:'add',id:'C'});
  assert.deepEqual(begin(),{ok:true,queued:1});
  assert.equal(cli(['claim']).ticket.id,'C');
  assert.equal(md(),before);
  save('Keep answers short.');
  const next=seed('D');
  assert.deepEqual(next.playbook.rules,['Keep answers short.']);
  assert.equal(history().length,2);
  console.log('PASS: feedback stays saved, older pending comments migrate, manual changes apply without learning');
}finally{rmSync(dir,{recursive:true,force:true});}
