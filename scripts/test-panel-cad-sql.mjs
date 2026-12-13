// Isolated PostgreSQL WASM. No hosted database or secrets are read.
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const modulePath=process.env.TERCIS_PGLITE_MODULE||'.tools.local/pg/node_modules/@electric-sql/pglite/dist/index.js';
const {PGlite}=await import(pathToFileURL(path.resolve(modulePath)).href);
const db=new PGlite();let current='bootstrap';const applied=[];
// Match psql's statement boundaries, preserving quoted PL/pgSQL bodies and strings.
function statements(sql){const result=[];let start=0,quote='',lineComment=false,block=0;for(let i=0;i<sql.length;i++){const ch=sql[i],next=sql[i+1];if(lineComment){if(ch==='\n')lineComment=false;continue;}if(block){if(ch==='/'&&next==='*'){block++;i++;}else if(ch==='*'&&next==='/'){block--;i++;}continue;}if(quote){if(quote==="'"||quote==='"'){if(ch===quote){if(next===quote)i++;else quote='';}}else if(sql.startsWith(quote,i)){i+=quote.length-1;quote='';}continue;}if(ch==='-'&&next==='-'){lineComment=true;i++;continue;}if(ch==='/'&&next==='*'){block++;i++;continue;}if(ch==="'"||ch==='"'){quote=ch;continue;}if(ch==='$'){const tag=sql.slice(i).match(/^\$(?:[a-zA-Z_][\w]*)?\$/)?.[0];if(tag){quote=tag;i+=tag.length-1;continue;}}if(ch===';'){result.push(sql.slice(start,i+1));start=i+1;}}if(sql.slice(start).trim())result.push(sql.slice(start));return result;}
async function execute(sql){for(const statement of statements(sql))await db.exec(statement);}
try{
 await execute(await readFile('tests/sql/bootstrap.sql','utf8'));
 for(const name of (await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')).sort()){current=name;await execute(await readFile('supabase/migrations/'+name,'utf8'));applied.push(name);}
 for(const name of ['onboarding_smoke.sql','portal_visibility_smoke.sql','panel_workspace.sql','panel_configurator.sql','panel_cad_assembly.sql','industrial_visual_experience.sql']){current=name;await execute(await readFile('tests/sql/'+name,'utf8'));console.log('PASS '+name);}
 const report={engine:(await db.query('select version()')).rows[0].version,migrations:applied.length,checks:['onboarding_smoke','portal_visibility_smoke','panel_workspace','panel_configurator','panel_cad_assembly','industrial_visual_experience'],remoteWrites:false};const out=process.env.TERCIS_PANEL_SQL_OUT||'output/panel-babylon-20261210';await mkdir(out,{recursive:true});await writeFile(path.join(out,'sql-results.json'),JSON.stringify(report,null,2));
}catch(error){console.error('FAIL '+current+': '+error.message+'; position='+error.position+'; internalPosition='+error.internalPosition+'; context='+error.where);process.exitCode=1;}finally{await db.close();}
