// Run only for local review. No installation and no network I/O in this step.
import {copyFile,readFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const dir=resolve(process.argv[2]||join(root,'node_modules'));
const output=join(root,'local-kit');
await mkdir(output,{recursive:true});
for(const [pkg,version,files] of [
  ['three','0.180.0',['build/three.module.js','build/three.core.js','examples/jsm/postprocessing/Pass.js']],
  ['@sparkjsdev/spark','2.5.0',['dist/spark.module.min.js']]
]){
  const src=join(dir,pkg);
  if(JSON.parse(await readFile(join(src,'package.json'),'utf8')).version!==version)throw Error('Expected '+pkg+'@'+version);
  for(const name of files)await copyFile(join(src,name),join(output,name.split('/').pop()));
  await copyFile(join(src,'LICENSE'),join(output,pkg.split('/').pop()+'-LICENSE.txt'));
}
