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
  if(db.prepare("INSERT OR IGNORE INTO metadata VALUES('manual-guidance')").run().changes){
    db.exec("UPDATE assessments SET outcome='Saved' WHERE outcome='Pending'");
  }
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
    SELECT r.review_id,'Saved' FROM rejections r JOIN tickets t ON r.ticket_id=t.id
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
    return book;
  }catch(error){
    throw Error('Poko cannot access the Playbook. Queue processing paused. Check Settings. '+error.message);
  }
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
  return {learned,suggestions:visible,moreSuggestions:items.length-visible.length};
}

function insertRule(rules,section,lesson,replace){
  const remaining=rules.filter(rule=>!replace.includes(rule));
  const title='### '+(section||'General');
  const index=remaining.indexOf(title);
  if(index<0)remaining.push(title,lesson);
  else{
    const next=remaining.findIndex((line,i)=>i>index&&heading(line));
    remaining.splice(next<0?remaining.length:next,0,lesson);
  }
  return remaining.filter((line,i)=>!heading(line)||(i+1<remaining.length&&!heading(remaining[i+1])));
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
