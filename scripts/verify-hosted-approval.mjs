// Read-only HTTP check with the project's PUBLIC client key, never service_role.
import {readFile} from 'node:fs/promises';
const source=await readFile('.env.local','utf8');
const value=name=>source.match(new RegExp('^'+name+'\\s*=\\s*(.+)$','m'))?.[1]?.trim().replace(/^['"]|['"]$/g,'');
const url=value('VITE_SUPABASE_URL'),key=value('VITE_SUPABASE_ANON_KEY');
if(!url||new URL(url).hostname!=='kgqudzovqtuilabmzxwe.supabase.co'||!key)throw Error('Expected configured TERCIS project and public key');
if(key.startsWith('sb_secret_'))throw Error('A secret key must never be used as a frontend key');
if(key.split('.').length===3&&JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role!=='anon')throw Error('Expected anonymous PUBLIC client key');
const response=await fetch(url+'/rest/v1/rpc/tercis_account_directory',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:'{}'});
const body=await response.json();
if(![401,403].includes(response.status)||body.code!=='42501')throw Error('Unexpected anonymous RPC response: HTTP '+response.status+' / '+String(body.code));
console.log(JSON.stringify({project:'kgqudzovqtuilabmzxwe',function:'tercis_account_directory',http:response.status,code:body.code,anonymousDenied:true,missingMigration:false}));
