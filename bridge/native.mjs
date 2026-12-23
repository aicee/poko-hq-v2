import {execute} from './store.mjs';
import {emitReady} from './events.mjs';
import {readFileSync} from 'node:fs';

function handle(request){
  if(request.type==='queue.ready')return emitReady();
  if(request.type!=='profile')return execute(request);
  try{
    const {name}=JSON.parse(readFileSync(new URL('./profile.local.json', import.meta.url),'utf8'));
    if(typeof name==='string'&&name.trim()&&name.length<=40)return {ok:true,name:name.trim()};
  }catch{/* Optional local greeting. */}
  return {ok:true,name:''};
}
let buffer=Buffer.alloc(0);
for await(const chunk of process.stdin){
  buffer=Buffer.concat([buffer,chunk]);
  while(buffer.length>=4){
    const size=buffer.readUInt32LE(0);
    if(size>1024*1024)process.exit(1);
    if(buffer.length<size+4)break;
    let result;
    try{result=await handle(JSON.parse(buffer.subarray(4,size+4).toString()));}
    catch{result={ok:false};}
    buffer=buffer.subarray(size+4);
    const data=Buffer.from(JSON.stringify(result));
    const header=Buffer.alloc(4);header.writeUInt32LE(data.length);
    process.stdout.write(Buffer.concat([header,data]));
  }
}
