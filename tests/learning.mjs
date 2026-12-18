import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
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
  const save=text=>execute({type:'savePlaybook',text,version:page().book.version});
  const cli=(args,report)=>JSON.parse(execFileSync(process.execPath,[join(import.meta.dirname,'../bridge/poko.mjs'),...args],
    {input:JSON.stringify(report),stdio:'pipe',encoding:'utf8'}));
  const begin=()=>cli(['begin']);
  const learn=({batch,through},...decisions)=>cli(['learn','--json'],{batch,through,decisions}).summary;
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
  const [a,b,c,d,e]=['A','B','C','D','E'].map(id=>'FICTION-'+id);
  seed(a);seed(b);seed(c,false);seed(d);seed(e);
  const raw='  Explain it simply.\nSkip emoji!  ';
  const first=reject(a,raw);
  const second=reject(b,'Use everyday words.');
  const third=reject(c,'Check this one case.');
  execute({type:'add',id:'NEXT'});
  const batch=begin();
  assert.equal(batch.queued,1);
  assert.equal(batch.feedback.length,3);
  assert.equal(batch.feedback[0].feedback,raw);
  assert.equal(batch.feedback[0].draft,report.draft);
  assert.equal(batch.feedback[2].issue,report.issue);
  assert.equal(batch.feedback[2].draft,null);
  assert(!JSON.stringify(batch).includes(report.finding));
  assert.throws(()=>execute({type:'begin'}));
  assert.throws(()=>execute({type:'learn'}));
  assert.throws(()=>cli(['claim']));
  const late=reject(d,'Keep paragraphs short.');
  const lesson='Use everyday words.\n\nLeave emojis out of customer replies.';
  const combined={reviewIds:[first,second],action:'learn',lesson,section:'Writing'};
  const skip={reviewIds:[third],action:'skip'};
  for(const invalid of [[combined],[combined,combined,skip],[combined,{...skip,reviewIds:[late]}],
    [{...combined,lesson:' '},skip],[{...combined,section:'x\n- injection'},skip],[{...combined,lesson:'a\n---\nb'},skip],
    [{...combined,lesson:'x\n### injection'},skip],[{...combined,replace:['missing']},skip],[{...combined,lesson:'x'.repeat(12000)},skip]]){
    assert.throws(()=>learn(batch,...invalid));
    assert.equal(page().awaiting,4);
    assert.deepEqual(page().book.rules,[]);
  }
  const result=learn(batch,combined,skip);
  assert.equal(result.added,1);
  assert.equal(result.skipped,1);
  assert.throws(()=>learn(batch,combined,skip));
  assert.deepEqual(history().map(item=>item.outcome),['Pending','Skipped','Learned','Learned']);
  assert.equal(history()[2].lesson,lesson);
  assert(md().includes('### Writing\n\n'+lesson));
  const ticket=cli(['claim',String(batch.through)]).ticket;
  assert.equal(ticket.id,'NEXT');
  assert.deepEqual(ticket.playbook.rules,['### Writing',lesson]);
  assert(!JSON.stringify(ticket).includes(raw));
  assert.equal(begin().feedback[0].reviewId,late);
  cli(['ready',ticket.id,ticket.token,'--json'],report);
  console.log('PASS: complete feedback batches, one combined lesson, original text, late arrivals and first-claim reuse');

  const edit=begin();
  const refined=lesson+' Use short paragraphs.';
  const refinement={reviewIds:[late],action:'learn',lesson:refined,section:'Writing',replace:[lesson]};
  save(page().book.rules.join('\n')+'\n\n---\n\nManual rule.');
  assert.throws(()=>learn(edit,refinement));
  const fresh=begin();
  assert.equal(fresh.queued,0);
  assert.deepEqual(fresh.rules,['### Writing',lesson,'Manual rule.']);
  assert(md().includes(lesson+'\n\n---\n\nManual rule.'));
  assert.equal(learn(fresh,refinement).refined,1);
  assert.equal(history()[2].lesson,lesson);
  assert.deepEqual(page().book.rules,['### Writing',refined,'Manual rule.']);
  assert(md().includes(refined+'\n\n---\n\nManual rule.'));
  const duplicate=reject(e,'Write short paragraphs.');
  assert.equal(learn(begin(),{reviewIds:[duplicate],action:'learn',lesson:refined}).covered,1);
  const last=reject(ticket.id,'This correction is only for this example.');
  const pending=begin();
  execute({type:'removeFeedback',id:ticket.id,reviewId:last,revision:execute({type:'details',id:ticket.id}).ticket.revision});
  assert.throws(()=>learn(pending,{reviewIds:[last],action:'skip'}));
  assert.deepEqual(begin().feedback,[]);
  assert.equal(status(ticket.id).state,5);
  console.log('PASS: empty queue learning, versioned refinements, historical wording and cancellation');

  seed('RESTORE');
  save('Manual rule.\n\nAnother manual rule.');
  const restore=reject('RESTORE','Please use everyday words again.');
  const restoreBatch=begin();
  assert(restoreBatch.removed.includes(refined));
  const original=md();
  writeFileSync(file,'broken');
  assert.throws(()=>learn(restoreBatch,{reviewIds:[restore],action:'learn',lesson:refined}),/cannot access the Playbook/);
  assert.equal(page().awaiting,1);
  writeFileSync(file,original);
  assert.equal(learn(restoreBatch,{reviewIds:[restore],action:'learn',lesson:refined}).needsApproval,1);
  assert.equal(history()[0].outcome,'Needs approval');
  assert.equal(md(),original);
  const decide=action=>({type:'decideSuggestion',action,key:page().suggestions[0].key,version:page().book.version});
  const add=decide('add');
  assert.throws(()=>execute(add,true));
  assert(execute({...add,version:'old'}).conflict);
  assert(!execute(add).conflict);
  assert(execute(add).conflict);
  assert.equal(history()[0].lesson,refined);
  assert(md().includes('Manual rule.\n\nAnother manual rule.\n\n---\n\n'+refined));

  seed('CONFLICT');seed('CLEAR');
  const conflict=reject('CONFLICT','Use emojis and keep paragraphs short.');
  const clear=reject('CLEAR','Paikliin ang mga paliwanag sa Pocket setup.');
  const ambiguous='Use emoji. Keep paragraphs short.';
  const other='Sa Pocket setup, paikliin ang paliwanag.';
  const summary=learn(begin(),{reviewIds:[conflict],action:'suggest',lesson:ambiguous,replace:[refined]},
    {reviewIds:[clear],action:'learn',section:'Pocket',lesson:other});
  assert.equal(summary.added,1);
  assert.equal(summary.needsApproval,1);
  assert.deepEqual(page().suggestions[0].conflicts,[refined]);
  assert(!md().includes(ambiguous));
  assert(seed('NEXT-TICKET').playbook.rules.includes(other));
  assert(!execute(decide('keep')).conflict);
  assert.equal(history()[1].outcome,'Skipped');
  assert(md().includes(refined));
  console.log('PASS: access failure, removed-rule approval, combined conflicts wait while independent lessons apply');
  seed('PAIR');
  const pair=[reject('PAIR','Make the tone a little more formal.'),reject('NEXT-TICKET','Use a more formal tone.')];
  learn(begin(),{reviewIds:pair,action:'suggest',lesson:'Use a formal tone.'});
  const remove=(id,reviewId)=>execute({type:'removeFeedback',id,reviewId,revision:execute({type:'details',id}).ticket.revision});
  remove('PAIR',pair[0]);
  assert.equal(page().suggestions.length,1);
  remove('NEXT-TICKET',pair[1]);
  assert.equal(page().suggestions.length,0);
  console.log('PASS: deleting the final supporting comment cancels an outstanding proposal');
}finally{rmSync(dir,{recursive:true,force:true});}
