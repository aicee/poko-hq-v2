import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync,renameSync,statSync,realpathSync,cpSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const temp=mkdtempSync(join(tmpdir(),'poko-install-'));
const home=join(temp,"Tester's Home");
const root=join(home,'My Apps','Poko HQ');
const env={...process.env,HOME:home,PATH:'/usr/bin:/bin'};
delete env.POKO_TEST_DIR;
const support=join(home,'Library/Application Support');
const file=join(support,'Google/Chrome/NativeMessagingHosts/org.poko.queue.json');
try{
  mkdirSync(join(root,'bridge'),{recursive:true});
  mkdirSync(join(root,'helper-queue'));
  for(const name of ['register','native','store','playbook','learning']){
    const script=join('bridge',name+'.mjs');
    copyFileSync(join(import.meta.dirname,'..',script),join(root,script));
  }
  const template='bridge/playbook-template.md';
  copyFileSync(join(import.meta.dirname,'..',template),join(root,template));
  const run=(...args)=>execFileSync(process.execPath,['bridge/register.mjs',...args],
    {cwd:root,env,stdio:['pipe','pipe','pipe']});
  // Verify isolation before executing any installer logic.
  assert.equal(execFileSync(process.execPath,['-p','require("node:os").homedir()'],{env,encoding:'utf8'}).trim(),home);
  run();
  const manifest=JSON.parse(readFileSync(file));
  assert.equal(manifest.allowed_origins.length,1);
  assert.match(manifest.allowed_origins[0],/^chrome-extension:\/\/[a-p]{32}\/$/);
  assert(manifest.path.startsWith(support+'/Poko HQ v2/'));
  const native=request=>{
    const body=Buffer.from(JSON.stringify(request));
    const header=Buffer.alloc(4);
    header.writeUInt32LE(body.length);
    const result=execFileSync(manifest.path,[manifest.allowed_origins[0]],{env,input:Buffer.concat([header,body])});
    assert.equal(result.readUInt32LE(),result.length-4);
    return JSON.parse(result.subarray(4));
  };
  assert.deepEqual(native({type:'profile'}),{ok:true,name:''});
  run('--name','River');
  assert.deepEqual(native({type:'profile'}),{ok:true,name:'River'});
  assert(native({type:'add',id:'FICTION-101'}).ok);
  assert.equal(native({type:'list'}).rows[0].id,'FICTION-101');
  const project=join(root,'PLAYBOOK.md');
  const legacy=join(support,'Poko HQ v2/PLAYBOOK.md');
  const base=readFileSync(join(root,template),'utf8');
  const approved=base+'\n### Writing\nA fictional lesson.\n';
  const settings=()=>native({type:'playbook'}).settings;
  writeFileSync(legacy,approved);
  writeFileSync(project,base);
  assert.match(settings().error,/Two Playbooks differ/);
  assert.equal(readFileSync(project,'utf8'),base);
  renameSync(project,project+'.aside');
  writeFileSync(legacy+'.recovery',base);
  assert.match(settings().error,/recovery/);
  assert(!existsSync(project));
  renameSync(legacy+'.recovery',legacy+'.aside');
  const migrated=settings();
  assert.equal(migrated.path,realpathSync(project));
  assert.equal(statSync(project).mode&0o777,0o600);
  assert.equal(readFileSync(project,'utf8'),approved);
  const saved=native({type:'savePlaybook',version:migrated.book.version,text:'### Writing\nNew lesson.'});
  assert.deepEqual(saved.settings.book.rules,['### Writing','New lesson.']);
  assert.equal(readFileSync(legacy,'utf8'),approved);
  renameSync(project,project+'.moved');
  assert.equal(settings().book,null);
  assert(!existsSync(project));
  renameSync(project+'.moved',project);
  assert.deepEqual(settings().book.rules,saved.settings.book.rules);
  // A second user receives only the project file, with no prior queue or history.
  const otherHome=join(temp,'Other Mac');
  mkdirSync(otherHome);
  cpSync(join(root,'bridge'),join(otherHome,'bridge'),{recursive:true,filter:path=>!path.endsWith('.local.json')});
  copyFileSync(project,join(otherHome,'PLAYBOOK.md'));
  const imported=JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',`
    import {execute} from './bridge/store.mjs';
    const inventory=execute({type:'list'});
    execute({type:'add',id:'FICTION-NEW'});
    const {ticket}=execute({type:'claim'},true);
    console.log(JSON.stringify({inventory,rules:ticket.playbook.rules}));
  `],{cwd:otherHome,env:{...env,HOME:otherHome}}));
  assert.deepEqual(imported.inventory.rows,[]);
  assert.deepEqual(imported.rules,saved.settings.book.rules);
  console.log('PASS: portable Playbook, backup, conflict, recovery and first claim on another Mac');
  run('--remove');
  assert(!existsSync(file)&&!existsSync(manifest.path));
  assert(existsSync(join(support,'Poko HQ v2/queue.sqlite')));
  run();
  assert.equal(native({type:'list'}).rows[0].id,'FICTION-101');
  writeFileSync(file,'{}');
  assert.throws(()=>run());
  assert.throws(()=>run('--remove'));
  assert.equal(readFileSync(file,'utf8'),'{}');
  console.log('PASS: isolated install, quoted paths, restricted PATH, greeting, messaging, preservation and conflict handling');
}finally{rmSync(temp,{force:true,recursive:true});}
