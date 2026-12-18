import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';

const dir=mkdtempSync(join(tmpdir(),'poko-upgrade-'));
process.env.POKO_TEST_DIR=dir;
try{
  const {execute}=await import('../bridge/store.mjs');
  // Populate the old tables before the first request runs the migration.
  const fixture=new DatabaseSync(join(dir,'queue.sqlite'));
  fixture.exec(`
    INSERT INTO tickets(id,state,revision) VALUES ('draft',0,'a'),('finding',0,'b'),('finished',1,'c'),('new',0,'d');
    INSERT INTO drafts VALUES ('draft','open','Earlier draft.'),('finished','current','Current draft.');
    INSERT INTO rejections VALUES ('open','draft','Change the tone.',1),('unresolved','finding','Shorter.',2),
      ('resolved','finished','Historical.',3),('orphan','removed','Deleted ticket.',4),('known','finished','Old style.',5),
      ('suggestion','finished','Check the policy.',6);
    INSERT INTO pending_finding_feedback VALUES ('unresolved','finding');
    INSERT INTO feedback_lessons VALUES ('open',NULL,NULL),('unresolved',NULL,NULL),('resolved',NULL,NULL),
      ('orphan',NULL,NULL),('known','no-emoji','added'),('suggestion','request:legacy','suggested');
    INSERT INTO rule_suggestions VALUES ('legacy','Check the current policy.',6);
  `);
  fixture.close();
  const begin=()=>execute({type:'begin'},true);
  const states=()=>execute({type:'list'}).rows.map(r=>r.state);
  const entries=()=>execute({type:'feedback'}).entries;
  const snapshot=begin();
  assert.deepEqual(states(),[5,5,1,0]);
  assert.equal(snapshot.queued,1);
  assert.deepEqual(snapshot.feedback.map(r=>r.reviewId),['open','unresolved']);
  assert.deepEqual(snapshot.feedback.map(r=>r.draft),['Earlier draft.',null]);
  assert.equal(begin().batch,snapshot.batch);
  assert.deepEqual(entries().map(item=>item.outcome),['Needs approval','Learned','Not recorded','Not recorded','Pending','Pending']);
  assert.equal(entries()[1].lesson,'Leave emojis out of customer replies.');
  assert.equal(execute({type:'status',id:'finished'}).review.draft,'Current draft.');
  assert.equal(execute({type:'playbook'}).settings.suggestions.length,1);
  const decision={action:'skip',reviewIds:['open','unresolved']};
  const request={type:'learn',batch:snapshot.batch,through:snapshot.through,decisions:[decision]};
  execute(request,true);
  assert.throws(()=>execute(request,true));
  assert.deepEqual(begin().feedback,[]);
  assert.equal(execute({type:'claim'},true).ticket.id,'new');
  assert.deepEqual(states(),[5,5,1,4]);
  console.log('PASS: only unresolved rejections migrate, older outcomes and pending approvals survive, no repeated learning');
}finally{rmSync(dir,{recursive:true,force:true});}
