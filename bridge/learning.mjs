import {createHash,randomUUID} from 'node:crypto';
import {formatRules,validRule,initializePlaybook,readPlaybook,savePlaybook} from './playbook.mjs';

// Historical codes are used only to recover the original wording of old lessons.
const legacyRules=new Map(Object.entries({
  "no-emoji": "Leave emojis out of customer replies.",
  "no-em-dash": "Use commas or full stops instead of em dashes.",
  "answer-first": "Lead with the answer, then give the supporting details.",
  "plain-language": "Use everyday words and explain any necessary technical terms.",
  "paragraphs": "Break long replies into short paragraphs, one idea per paragraph.",
  "one-question": "Ask one focused question at a time.",
  "next-step": "When action is needed, end with a clear next step.",
  "no-repeat-asks": "Check what the customer already provided before asking for more information.",
  "one-apology": "When an apology is appropriate, apologize once and move on to the solution.",
  "match-language": "Reply in the language the customer used unless they request another language.",
  "steps": "Use numbered steps for instructions that need to be followed in order.",
  "no-signoff": "Finish the message without a sign-off or signature.",
  "use-emoji": "Use emojis in replies.",
  "use-em-dash": "Use em dashes in replies.",
  "use-signoff": "Include a sign-off in replies.",
  "english-only": "Reply in English only.",
  "bullets": "Use bullet points instead of numbered steps.",
  "group-questions": "Group related questions together."
}));

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const heading=line=>line.startsWith('### ');
const normalize=text=>text.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ').replace(/[.!]+$/,'');
const same=(a,b)=>normalize(a)===normalize(b);

export function installLearning(db){
  db.exec(`
    CREATE TABLE IF NOT EXISTS feedback_lessons(review_id TEXT PRIMARY KEY REFERENCES rejections(review_id), topic TEXT, outcome TEXT);
    CREATE TABLE IF NOT EXISTS rule_suggestions(key TEXT PRIMARY KEY, wording TEXT, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS suggestion_details(
      key TEXT PRIMARY KEY REFERENCES rule_suggestions(key) ON DELETE CASCADE, section TEXT NOT NULL, targets TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS assessments(
      review_id TEXT PRIMARY KEY REFERENCES rejections(review_id), outcome TEXT NOT NULL, lesson TEXT, suggestion TEXT
    );
    CREATE TABLE IF NOT EXISTS known_rules(wording TEXT PRIMARY KEY, removed INTEGER NOT NULL);
    CREATE TRIGGER IF NOT EXISTS assessment_changed AFTER UPDATE OF outcome ON assessments BEGIN
      UPDATE tickets SET revision=lower(hex(randomblob(16))) WHERE state=5 AND id=(SELECT ticket_id FROM rejections WHERE review_id=NEW.review_id);
    END;`);
}

export function migrateFeedback(db){
  if(!db.prepare("INSERT OR IGNORE INTO metadata VALUES('independent-feedback')").run().changes)return;
  // Preserve missing-file protection for installations that previously used the Playbook.
  if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='playbook_settings'").get()){
    db.exec("INSERT OR IGNORE INTO metadata SELECT 'playbook-created' FROM playbook_settings WHERE mode<>'off' OR last_used IS NOT NULL");
  }
  const save=db.prepare('INSERT INTO assessments VALUES(?,?,?,?)');
  const old=db.prepare(`SELECT l.*,s.key FROM feedback_lessons l LEFT JOIN rule_suggestions s
    ON l.topic IN ('request:'||s.key,'suggestion:'||s.key) AND s.wording IS NOT NULL`).all();
  for(const {review_id,topic,outcome,key} of old){
    const lesson=legacyRules.get(topic);
    if(outcome==='added'&&lesson){
      save.run(review_id,'Learned',lesson,null);
      db.prepare('INSERT OR IGNORE INTO known_rules VALUES(?,0)').run(lesson);
    }
    if(outcome==='covered')save.run(review_id,'Already covered',null,null);
    if(outcome==='skipped')save.run(review_id,'Skipped',null,null);
    if(outcome==='suggested'){
      const link=key??(lesson&&db.prepare('SELECT key FROM rule_suggestions WHERE wording=?').get(lesson)?.key);
      if(link)save.run(review_id,'Needs approval',null,link);
    }
  }
  // A missing topic alone doesn't mean that a historical review is still outstanding.
  db.exec(`
    UPDATE tickets SET state=5, token=NULL, expires=NULL, revision=lower(hex(randomblob(16)))
    WHERE state IN (0,4) AND id IN (
      SELECT ticket_id FROM drafts JOIN rejections USING(review_id,ticket_id)
      UNION SELECT ticket_id FROM pending_finding_feedback
    );
    INSERT OR IGNORE INTO assessments(review_id,outcome)
    SELECT r.review_id,'Pending' FROM rejections r JOIN tickets t ON r.ticket_id=t.id
      LEFT JOIN feedback_lessons l USING(review_id)
      WHERE t.state=5 AND r.feedback<>'' AND l.outcome IS NULL AND r.review_id IN (
        SELECT review_id FROM drafts UNION SELECT review_id FROM pending_finding_feedback
      );`);
}

export function currentBook(db,dir){
  try{
    initializePlaybook(db,dir);
    const book=readPlaybook(dir);
    db.prepare("INSERT OR IGNORE INTO metadata VALUES('playbook-root')").run();
    const active=new Set(book.rules.filter(line=>!heading(line)));
    for(const {wording} of db.prepare('SELECT wording FROM known_rules WHERE removed=0').all()){
      if(!active.delete(wording))db.prepare('UPDATE known_rules SET removed=1 WHERE wording=?').run(wording);
    }
    for(const rule of active)db.prepare('INSERT OR REPLACE INTO known_rules VALUES(?,0)').run(rule);
    return book;
  }catch(error){
    throw Error('Poko cannot access the Playbook. Queue processing paused. Check Settings. '+error.message);
  }
}

const pending=`FROM assessments a JOIN rejections r USING(review_id) WHERE a.outcome='Pending' AND r.feedback<>''`;
export function hasPending(db,through){
  return db.prepare('SELECT 1 '+pending+' AND r.rowid<=? LIMIT 1').get(through);
}

function suggestions(db){
  return db.prepare(`SELECT key,wording,section,targets FROM rule_suggestions LEFT JOIN suggestion_details USING(key)
    WHERE wording IS NOT NULL ORDER BY created,rule_suggestions.rowid`).all()
    .map(({targets,...item})=>({...item,conflicts:JSON.parse(targets??'[]')}));
}
export function learningInfo(db,book){
  const learned=db.prepare("SELECT DISTINCT lesson FROM assessments WHERE outcome='Learned'").all()
    .map(r=>r.lesson).filter(rule=>book?.rules.includes(rule));
  const items=suggestions(db);
  const visible=items.slice(0,3);
  for(const item of visible){
    item.duplicate=book?.rules.some(line=>same(line,item.wording));
    item.stale=item.conflicts.some(line=>!book?.rules.includes(line));
  }
  return {learned,suggestions:visible,moreSuggestions:items.length-visible.length,awaiting:db.prepare('SELECT count(*) n '+pending).get().n};
}

export function begin(db,{rules,version},through=db.prepare('SELECT coalesce(max(rowid),0) n FROM rejections').get().n){
  const feedback=db.prepare(`SELECT r.review_id AS reviewId,r.feedback,coalesce(d.draft,p.draft) AS draft,i.issue
    FROM assessments a JOIN rejections r USING(review_id)
    LEFT JOIN drafts d USING(review_id,ticket_id) LEFT JOIN prior_drafts p USING(review_id,ticket_id)
    LEFT JOIN pending_finding_feedback f USING(review_id,ticket_id)
    LEFT JOIN ticket_info i ON i.ticket_id=coalesce(d.ticket_id,f.ticket_id)
    WHERE a.outcome='Pending' AND r.feedback<>'' AND r.rowid<=? ORDER BY r.rowid`).all(through);
  const queued=db.prepare('SELECT count(*) n FROM tickets WHERE state=0').get().n;
  if(!feedback.length)return {through,queued,feedback};
  const removed=db.prepare('SELECT wording FROM known_rules WHERE removed=1 ORDER BY wording').all().map(row=>row.wording);
  const awaitingApproval=suggestions(db);
  const batch=hash([through,version,feedback,removed,awaitingApproval]);
  return {through,queued,feedback,batch,version,rules,removed,awaitingApproval};
}

function insertRule(rules,section,lesson,replace){
  const remaining=rules.filter(rule=>!replace.includes(rule));
  if(!section){
    const next=remaining.findIndex(heading);
    remaining.splice(next<0?remaining.length:next,0,lesson);
  }else{
    const title='### '+section;
    const index=remaining.indexOf(title);
    if(index<0)remaining.push(title,lesson);
    else remaining.splice(index+1,0,lesson);
  }
  return remaining.filter((line,i)=>!heading(line)||(i+1<remaining.length&&!heading(remaining[i+1])));
}

export function learn(db,dir,{batch,through,decisions}){
  if(!Number.isSafeInteger(through)||through<0||!Array.isArray(decisions))throw Error('Invalid feedback batch');
  const book=currentBook(db,dir);
  const snapshot=begin(db,book,through);
  if(!batch||batch!==snapshot.batch)throw Error('Feedback or Playbook changed. Begin again.');
  const {version,feedback,removed,awaitingApproval}=snapshot;
  const pendingIds=new Set(feedback.map(entry=>entry.reviewId));
  let rules=book.rules;
  const summary={comments:feedback.length,added:0,refined:0,covered:0,skipped:0,needsApproval:0};
  for(const decision of decisions){
    const {reviewIds,action,lesson,section='',replace=[]}=decision;
    if(!Array.isArray(reviewIds)||!reviewIds.length||!reviewIds.every(id=>pendingIds.delete(id)))throw Error('Unknown or repeated feedback');
    let outcome,link=null;
    if(action==='skip'||action==='covered'){
      if(lesson!==undefined||section||replace.length)throw Error('Unexpected lesson');
      outcome=action==='skip'?'Skipped':'Already covered';
    }else{
      if(!['learn','suggest'].includes(action)||!validRule(lesson)||(section!==''&&(!validRule(section)||section.includes('\n')))||
        !Array.isArray(replace)||!replace.every(line=>snapshot.rules.includes(line)&&!heading(line)&&rules.includes(line)))throw Error('Invalid lesson or stale replacement');
      const existing=awaitingApproval.find(item=>same(item.wording,lesson));
      if(rules.some(rule=>same(rule,lesson)))outcome='Already covered';
      else if(action==='suggest'||existing||removed.some(rule=>same(rule,lesson))){
        outcome='Needs approval';
        link=existing?.key??randomUUID();
        if(!existing){
          db.prepare('INSERT INTO rule_suggestions VALUES(?,?,?)').run(link,lesson,Date.now());
          db.prepare('INSERT INTO suggestion_details VALUES(?,?,?)').run(link,section,JSON.stringify(replace));
          awaitingApproval.push({key:link,wording:lesson});
        }
      }else{
        rules=insertRule(rules,section,lesson,replace);
        outcome='Learned';
        summary[replace.length?'refined':'added']++;
      }
    }
    if(outcome==='Skipped')summary.skipped+=reviewIds.length;
    if(outcome==='Already covered')summary.covered+=reviewIds.length;
    if(outcome==='Needs approval')summary.needsApproval+=reviewIds.length;
    for(const id of reviewIds)db.prepare('UPDATE assessments SET outcome=?,lesson=?,suggestion=? WHERE review_id=?')
      .run(outcome,outcome==='Learned'?lesson:null,link,id);
  }
  if(pendingIds.size)throw Error('Assess every pending comment once');
  if(rules!==book.rules){
    for(const rule of rules)if(rule&&!heading(rule))db.prepare('INSERT OR REPLACE INTO known_rules VALUES(?,0)').run(rule);
    if(!savePlaybook(dir,version,formatRules(rules)))throw Error('Playbook changed. Begin again.');
  }
  return {summary};
}

export function decideSuggestion(db,dir,{key,version,action}){
  if(!['add','replace','keep','dismiss'].includes(action))throw Error('Invalid rule decision');
  const item=suggestions(db).find(s=>s.key===key);
  const book=currentBook(db,dir);
  if(!item||version!==book.version)return false;
  const {wording,section,conflicts}=item;
  const duplicate=book.rules.some(line=>same(line,wording));
  const approve=action==='add'||action==='replace';
  if(approve){
    if(!validRule(wording)||duplicate||!conflicts.every(line=>book.rules.includes(line))||!!conflicts.length!==(action==='replace'))return false;
    const rules=insertRule(book.rules,section,wording,conflicts);
    if(!savePlaybook(dir,version,formatRules(rules)))return false;
  }
  db.prepare('UPDATE assessments SET outcome=?,lesson=?,suggestion=NULL WHERE suggestion=?')
    .run(approve?'Learned':duplicate?'Already covered':'Skipped',approve?wording:null,key);
  db.prepare('DELETE FROM rule_suggestions WHERE key=?').run(key);
  return true;
}
