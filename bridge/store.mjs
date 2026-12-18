import {installLearning,migrateFeedback,learningInfo,decideSuggestion,begin,learn,currentBook,hasPending} from './learning.mjs';
import {appDir,bookDir as dir,needsRecovery,savePlaybook,standingRule} from './playbook.mjs';
import { DatabaseSync } from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
process.umask(0o077);
mkdirSync(appDir,{recursive:true,mode:0o700});
const db=new DatabaseSync(join(appDir,'queue.sqlite'));
db.exec(`PRAGMA busy_timeout=5000;
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS tickets(
 id TEXT UNIQUE NOT NULL, state INTEGER DEFAULT 0, token TEXT, expires INTEGER, finding TEXT DEFAULT '', revision TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ratings(
 ticket_id TEXT PRIMARY KEY REFERENCES tickets(id) ON DELETE CASCADE,
 confidence TEXT NOT NULL CHECK(confidence IN ('High','Medium','Low')),
 reason TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS drafts(
 ticket_id TEXT PRIMARY KEY REFERENCES tickets(id) ON DELETE CASCADE,
 review_id TEXT UNIQUE NOT NULL, draft TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS rejections(
 review_id TEXT PRIMARY KEY, ticket_id TEXT NOT NULL, feedback TEXT NOT NULL, created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS pending_finding_feedback(
 review_id TEXT PRIMARY KEY REFERENCES rejections(review_id),
 ticket_id TEXT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS ticket_info(
 ticket_id TEXT PRIMARY KEY REFERENCES tickets(id) ON DELETE CASCADE,
 issue TEXT, sentiment TEXT, updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS prior_drafts(
 review_id TEXT PRIMARY KEY REFERENCES rejections(review_id),
 ticket_id TEXT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
 draft TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS feedback_ticket ON rejections(ticket_id);
CREATE TRIGGER IF NOT EXISTS ticket_added AFTER INSERT ON tickets BEGIN
 INSERT INTO ticket_info(ticket_id,updated) VALUES(NEW.id,CAST(unixepoch('subsec')*1000 AS INTEGER));
END;
CREATE TRIGGER IF NOT EXISTS ticket_updated AFTER UPDATE OF revision ON tickets BEGIN
 INSERT INTO ticket_info(ticket_id,updated) VALUES(NEW.id,CAST(unixepoch('subsec')*1000 AS INTEGER))
 ON CONFLICT(ticket_id) DO UPDATE SET updated=excluded.updated;
END;
CREATE TABLE IF NOT EXISTS metadata(key TEXT PRIMARY KEY);`);
installLearning(db);
const sql=(query,...args)=>db.prepare(query).run(...args);
const valid=id=>typeof id==='string' && /^[a-zA-Z0-9_-]{1,200}$/.test(id);
function requireThat(ok,message='Invalid request'){if(!ok)throw Error(message);}

function settings(request){
  let conflict=false;
  if(request.type==='savePlaybook'){
    const {version}=currentBook(db,dir);
    conflict=request.version!==version||!savePlaybook(dir,version,request.text);
  }
  if(request.type==='decideSuggestion')conflict=!decideSuggestion(db,dir,request);
  let book=null,error;
  try{book=currentBook(db,dir);}catch(e){error=e.message;}
  return {settings:{standingRule,book,error,path:join(dir,'PLAYBOOK.md'),recovery:!book&&needsRecovery(dir),...learningInfo(db,book)},conflict};
}
// Details are fetched for one ticket on demand. Never send the internal finding or claim token.
function ticketDetails(id,before){
  requireThat(before===undefined||(Number.isSafeInteger(before)&&before>0));
  const ticket=db.prepare(`SELECT t.id,t.state,t.revision,i.issue,i.sentiment,i.updated,
    CASE WHEN t.state IN (1,3,5) THEN a.confidence END AS confidence,
    CASE WHEN t.state IN (1,3,5) THEN a.reason END AS reason,
    CASE WHEN t.state IN (1,3) AND r.review_id IS NULL THEN d.draft END AS draft
    FROM tickets t LEFT JOIN ticket_info i ON i.ticket_id=t.id
    LEFT JOIN ratings a ON a.ticket_id=t.id LEFT JOIN drafts d ON d.ticket_id=t.id
    LEFT JOIN rejections r ON r.review_id=d.review_id WHERE t.id=?`).get(id);
  if(!ticket)return {ticket:null};
  // Bound each native message even when the ticket has many long rejected drafts.
  const entries=db.prepare(`SELECT r.rowid AS cursor,r.review_id AS reviewId,r.created,r.feedback,coalesce(p.draft,d.draft) AS draft,
    coalesce(a.outcome,'Not recorded') AS outcome,a.lesson
    FROM rejections r LEFT JOIN assessments a USING(review_id) LEFT JOIN prior_drafts p USING(review_id,ticket_id)
    LEFT JOIN drafts d USING(review_id,ticket_id)
    WHERE r.ticket_id=? AND r.feedback<>'' AND r.rowid<? ORDER BY r.rowid DESC LIMIT 6`).all(id,before??Number.MAX_SAFE_INTEGER);
  ticket.next=entries.length>5?entries[4].cursor:null;
  ticket.feedback=entries.slice(0,5).map(({cursor,...entry})=>entry);
  return {ticket};
}
function run(request,agent){
  const {type,id,state,revision,legacy,token,finding,confidence,reason,draft,feedback,issue,sentiment,before,through=Number.MAX_SAFE_INTEGER}=request;
  let {reviewId}=request;
  migrateFeedback(db);
  const now=Date.now();
  // Move retired holds to human review once. Preserve IDs, order and saved findings.
  if(sql("INSERT OR IGNORE INTO metadata VALUES('retired-holds')").changes){
    sql('UPDATE tickets SET state=1,revision=? WHERE state=2',randomUUID());
  }
  sql('UPDATE tickets SET state=0,token=NULL,expires=NULL,revision=? WHERE state=4 AND expires<=?',randomUUID(),now);
  if(!agent&&['playbook','savePlaybook','decideSuggestion'].includes(type))return settings(request);
  if(agent&&type==='begin'){
    requireThat(Number.isSafeInteger(through)&&through>=0);
    return begin(db,currentBook(db,dir),request.through);
  }
  if(agent&&type==='learn')return learn(db,dir,request);
  if(type==='migrate'){
    requireThat(Array.isArray(legacy));
    if(sql("INSERT OR IGNORE INTO metadata VALUES('imported')").changes){
      for(const row of legacy){
        requireThat(valid(row.id)&&[0,1,2,3].includes(row.state));
        sql('INSERT OR IGNORE INTO tickets(id,state,revision) VALUES(?,?,?)',row.id,row.state===2?1:row.state,randomUUID());
      }
    }
    return {};
  }
  if(type==='list'){
    // Keep the agent's queue inventory minimal. Only HQ lists include the saved sentiment.
    const rows=db.prepare(agent
      ? 'SELECT id,state,revision,expires FROM tickets ORDER BY rowid'
      : 'SELECT t.id,t.state,t.revision,t.expires,i.sentiment FROM tickets t LEFT JOIN ticket_info i ON i.ticket_id=t.id ORDER BY t.rowid'
    ).all();
    return {rows};
  }
  if(type==='feedback'&&!agent){
    const entries=db.prepare(`SELECT ticket_id AS id,review_id AS reviewId,feedback,created,
      coalesce(a.outcome,'Not recorded') AS outcome,a.lesson FROM rejections r
      LEFT JOIN assessments a USING(review_id) WHERE feedback<>'' ORDER BY r.rowid DESC LIMIT 50`).all();
    return {entries};
  }
  if(type==='clear'&&!agent){
    const current=db.prepare('SELECT revision FROM tickets ORDER BY rowid').all().map(r=>r.revision);
    requireThat(JSON.stringify(current)===JSON.stringify(revision),'Queue changed');
    sql('DELETE FROM tickets');
    return {};
  }
  if(type==='claim'&&agent){
    const row=db.prepare('SELECT id FROM tickets WHERE state=0 ORDER BY rowid LIMIT 1').get();
    if(!row)return {ticket:null};
    requireThat(Number.isSafeInteger(through)&&through>=0);
    requireThat(!hasPending(db,through),'Assess pending feedback with begin and learn before claiming tickets.');
    const {rules}=currentBook(db,dir);
    const lease=randomUUID(),expires=now+30*60*1000;
    sql('UPDATE tickets SET state=4,token=?,expires=?,revision=? WHERE id=?',lease,expires,randomUUID(),row.id);
    return {ticket:{id:row.id,standingRule,playbook:{rules},url:'https://helper-pocket.vercel.app/all?id='+row.id,token:lease,expires}};
  }
  requireThat(valid(id),'Invalid ticket ID');
  if(type==='details'&&!agent)return ticketDetails(id,before);
  if(type==='completeTicket'&&!agent){
    requireThat(typeof revision==='string'&&revision);
    requireThat(sql('UPDATE tickets SET state=3,revision=? WHERE id=? AND revision=? AND state IN (0,1)',randomUUID(),id,revision).changes,'Ticket changed');
    return {id};
  }
  if(type==='removeFeedback'&&!agent){
    requireThat(typeof revision==='string'&&revision&&valid(reviewId));
    // Keep the rejection so deleting its comment can never reactivate a draft.
    requireThat(sql('UPDATE tickets SET revision=? WHERE id=? AND revision=? AND state<>4',randomUUID(),id,revision).changes,'Ticket changed');
    requireThat(sql("UPDATE rejections SET feedback='' WHERE ticket_id=? AND review_id=? AND feedback<>''",id,reviewId).changes,'Feedback changed');
    const removed=db.prepare("DELETE FROM assessments WHERE review_id=? AND outcome IN ('Pending','Needs approval') RETURNING suggestion").get(reviewId);
    if(removed?.suggestion){
      sql('DELETE FROM rule_suggestions WHERE key=? AND NOT EXISTS (SELECT 1 FROM assessments WHERE suggestion=?)',removed.suggestion,removed.suggestion);
    }
    return {id};
  }
  if(type==='removeTicket'&&!agent){
    // Match the exact version shown in HQ, including after a clear and re-add.
    requireThat(typeof revision==='string' && revision.length>0);
    requireThat(sql('DELETE FROM tickets WHERE id=? AND revision=?',id,revision).changes===1,'Ticket changed');
    return {id};
  }
  if(type==='add'||type==='status'){
    if(type==='add')sql('INSERT OR IGNORE INTO tickets(id,revision) VALUES(?,?)',id,randomUUID());
    if(type==='add')return {queued:true};
    // The bar may read a single matching ticket. Findings never leave the local agent interface.
    const row=db.prepare('SELECT state,revision FROM tickets WHERE id=?').get(id);
    if(!row)return {id,queued:false};
    const rating=(row.state===1||row.state===3)
      ? db.prepare('SELECT confidence,reason FROM ratings WHERE ticket_id=?').get(id)
      : null;
    const result={id,queued:true,state:row.state,rating:rating??null};
    if(row.state===0||row.state===1)result.revision=row.revision;
    if(row.state===5)result.hasFeedback=!!db.prepare("SELECT 1 FROM rejections WHERE ticket_id=? AND feedback<>'' LIMIT 1").get(id);
    if(row.state===1){
      result.review=db.prepare('SELECT review_id AS reviewId,draft FROM drafts WHERE ticket_id=? AND NOT EXISTS (SELECT 1 FROM rejections WHERE review_id=drafts.review_id)').get(id)??null;
    }
    return result;
  }
  if(!agent&&['authorizeInsert','reject'].includes(type)){
    const row=db.prepare(`SELECT d.review_id,d.draft FROM tickets t LEFT JOIN drafts d ON t.id=d.ticket_id
      AND NOT EXISTS (SELECT 1 FROM rejections WHERE review_id=d.review_id)
      WHERE t.id=? AND t.state=1 AND t.revision=?`).get(id,revision);
    requireThat(row&&row.review_id===(reviewId??null),'Review changed');
    if(type==='authorizeInsert'){
      requireThat(row.review_id,'No draft available');
      return {id,revision,reviewId,draft:row.draft};
    }
    requireThat(typeof feedback==='string'&&feedback.trim()&&feedback.length<=2000,'Provide feedback of 1 to 2000 characters');
    // A finding has no draft ID. Its feedback still belongs to this exact revision.
    reviewId=row.review_id??randomUUID();
    sql('INSERT INTO rejections(review_id,ticket_id,feedback,created) VALUES(?,?,?,?)',reviewId,id,feedback,now);
    if(!row.review_id)sql('INSERT INTO pending_finding_feedback VALUES(?,?)',reviewId,id);
    sql("INSERT INTO assessments(review_id,outcome) VALUES(?,'Pending')",reviewId);
    sql('UPDATE tickets SET state=5,revision=? WHERE id=?',randomUUID(),id);
    return {id,reviewId};
  }
  if(type==='set'&&!agent){
    requireThat([0,1,3].includes(state));
    requireThat(sql("UPDATE tickets SET state=?,revision=?,token=NULL,expires=NULL,finding=CASE WHEN ?=0 THEN '' ELSE finding END WHERE id=? AND revision=? AND state<>5",state,randomUUID(),state,id,revision).changes,'Queue changed');
    if(state===0){
      sql('DELETE FROM ratings WHERE ticket_id=?',id);
      sql('UPDATE ticket_info SET issue=NULL,sentiment=NULL WHERE ticket_id=?',id);
      sql('DELETE FROM drafts WHERE ticket_id=?',id);
    }
    return {};
  }
  if(type==='show'&&agent){
    const row=db.prepare('SELECT id,state,finding,confidence,reason FROM tickets LEFT JOIN ratings ON ticket_id=id WHERE id=?').get(id);
    if(row){
      const info=db.prepare('SELECT issue,sentiment,updated FROM ticket_info WHERE ticket_id=?').get(id);
      if(info?.updated)row.updated=info.updated;
      if(info?.issue)row.issue=info.issue;
      if(info?.sentiment)row.sentiment=info.sentiment;
      const saved=db.prepare('SELECT d.review_id AS reviewId,d.draft,r.feedback FROM drafts d LEFT JOIN rejections r USING(review_id,ticket_id) WHERE d.ticket_id=?').get(id);
      if(saved&&saved.feedback===null)row.review=saved;
    }
    return {result:row??null};
  }
  if(type==='finish'&&agent){
    requireThat([0,1].includes(state)&&typeof token==='string'&&typeof finding==='string'&&finding.length<=12000&&(state===0||finding.trim()),'Provide a short plain-text finding');
    for(const [key,value,limit] of [['issue',issue,600],['sentiment',sentiment,200]]){
      requireThat(state===1 ? typeof value==='string'&&value.trim()&&value.length<=limit : value===undefined,'Provide a short plain-text '+key);
    }
    const rated=confidence!==undefined||reason!==undefined;
    if(rated){
      requireThat(state===1&&['High','Medium','Low'].includes(confidence),'Confidence must be High, Medium or Low');
      requireThat(typeof reason==='string'&&reason.trim().length>0&&reason.length<=600,'Provide a confidence reason of 1 to 600 characters');
    }
    if(draft!==undefined)requireThat(rated&&state===1&&typeof draft==='string'&&draft.trim()&&draft.length<=20000,'Provide a nonempty plain-text draft of up to 20000 characters');
    requireThat(sql('UPDATE tickets SET state=?,finding=?,revision=?,token=NULL,expires=NULL WHERE id=? AND token=? AND state=4 AND expires>?',state,finding,randomUUID(),id,token,now).changes,'Claim expired or ticket changed');
    // The lease check, finding and rating commit together or roll back together.
    sql('DELETE FROM ratings WHERE ticket_id=?',id);
    if(rated)sql('INSERT INTO ratings(ticket_id,confidence,reason) VALUES(?,?,?)',id,confidence,reason.trim());
    if(state===1){
      requireThat(sql('UPDATE ticket_info SET issue=?,sentiment=? WHERE ticket_id=? AND updated>0',issue.trim(),sentiment.trim(),id).changes===1,'Could not record the ticket summary');
      if(draft===undefined)return {id,state};
      sql('DELETE FROM drafts WHERE ticket_id=?',id);
      sql('DELETE FROM pending_finding_feedback WHERE ticket_id=?',id);
      sql('INSERT INTO drafts(ticket_id,review_id,draft) VALUES(?,?,?)',id,randomUUID(),draft.trim());
    }
    return {id,state};
  }
  throw Error('Unsupported action');
}
export function execute(request,agent=false){
  db.exec('BEGIN IMMEDIATE');
  try{
    const result=run(request,agent);
    db.exec('COMMIT');
    return {ok:true,...result};
  }catch(error){db.exec('ROLLBACK');throw error;}
}
