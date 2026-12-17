import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const temp=mkdtempSync(join(tmpdir(),'poko-install-'));
const home=join(temp,"Tester's Home");
const root=join(home,'My Apps','Poko HQ');
const env={...process.env,HOME:home,POKO_TEST_DIR:join(temp,'db'),PATH:'/usr/bin:/bin'};
const support=join(home,'Library/Application Support');
const file=join(support,'Google/Chrome/NativeMessagingHosts/org.poko.queue.json');
try{
  mkdirSync(join(root,'bridge'),{recursive:true});
  mkdirSync(join(root,'helper-queue'));
  for(const name of ['register','native','store']){
    const script=join('bridge',name+'.mjs');
    copyFileSync(join(import.meta.dirname,'..',script),join(root,script));
  }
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
  run('--remove');
  assert(!existsSync(file)&&!existsSync(manifest.path));
  assert(existsSync(join(env.POKO_TEST_DIR,'queue.sqlite')));
  run();
  assert.equal(native({type:'list'}).rows[0].id,'FICTION-101');
  writeFileSync(file,'{}');
  assert.throws(()=>run());
  assert.throws(()=>run('--remove'));
  assert.equal(readFileSync(file,'utf8'),'{}');
  console.log('PASS: isolated install, quoted paths, restricted PATH, greeting, messaging, preservation and conflict handling');
}finally{rmSync(temp,{force:true,recursive:true});}
