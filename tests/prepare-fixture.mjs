import {cp} from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const ext=path.join(root,'.test-extension');
await cp(path.join(root,'extension'),ext,{recursive:true});
console.log('Load unpacked in a separate test Chrome profile: '+ext);
