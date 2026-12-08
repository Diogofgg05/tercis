// Disposable local PostgreSQL only. No published ports or hosted credentials.
import {execFileSync} from 'node:child_process';
import {readFile,readdir} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
const name='tercis-studio-'+randomUUID().slice(0,8);
const executable=process.env.TERCIS_DOCKER||'docker';
const docker=(args,input)=>execFileSync(executable,args,{input,maxBuffer:64*1024*1024,stdio:['pipe','pipe','pipe']});
let database='postgres';
const sql=input=>docker(['exec','-i',name,'psql','-h','/tmp','-X','-qAt','-U','postgres','-v','ON_ERROR_STOP=1','-d',database],input).toString();
try{
 docker(['run','--detach','--network','none','--user','postgres','--name',name,'--entrypoint','bash','public.ecr.aws/supabase/postgres:17.12.0.000','-lc',"initdb -D /tmp/tercis-db -U postgres --auth=trust --encoding=UTF8 --no-locale >/tmp/init.log 2>&1 && exec postgres -D /tmp/tercis-db -c listen_addresses='' -c unix_socket_directories=/tmp"]);
 let ready=false;for(let i=0;i<60;i++){try{sql('select 1');ready=true;break;}catch{await new Promise(r=>setTimeout(r,500));}}if(!ready)throw Error('Local PostgreSQL did not start');
 sql('CREATE DATABASE tercis_test');database='tercis_test';
 sql(await readFile('tests/sql/bootstrap.sql','utf8'));
 const migrations=(await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')).sort();
 for(const f of migrations){try{sql(await readFile('supabase/migrations/'+f,'utf8'));}catch(e){throw Error(f+': '+e.stderr?.toString());}}
 console.log('PASS '+migrations.length+' migrations in clean PostgreSQL');
 const workflow=await readFile('.github/workflows/tercis-quality.yml','utf8');
 const regressions=[...workflow.matchAll(/run: psql -v ON_ERROR_STOP=1 -f (tests\/sql\/[\w./-]+\.sql)/g)].map(m=>m[1]);
 for(const file of [...new Set([...regressions,'tests/sql/quotation_studio.sql','tests/sql/industrial_quote_scale.sql','tests/sql/full_quote_templates.sql','tests/sql/commercial_composition.sql'])]){try{sql(await readFile(file,'utf8'));console.log('PASS '+file);}catch(e){throw Error(file+': '+e.stderr?.toString());}}
 const recovery=docker(['exec','-i',name,'env','PGHOST=/tmp','PGUSER=postgres','PGDATABASE=tercis_test','bash','-s'],(await readFile('scripts/verify-backup-restore.sh','utf8')).replace(/\r\n/g,'\n'));console.log(recovery.toString());
}finally{try{docker(['rm','-f',name]);}catch{/* Already removed. */}}
