import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const require=createRequire(import.meta.url);
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
for(const args of [[require.resolve('typescript/bin/tsc'),'-p','scripts/tsconfig.pharmacy-tests.json'],['--test','scripts/pharmacy.unit.cjs']]){
  const p=spawnSync(process.execPath,args,{cwd:root,stdio:'inherit'});
  if(p.error)throw p.error;
  if(p.status!==0)process.exit(p.status??1);
}
