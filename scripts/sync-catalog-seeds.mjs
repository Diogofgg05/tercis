// Keep seed metadata aligned with audited source records; never apply to a database.
import {readFile,writeFile} from 'node:fs/promises';
const rows=(await Promise.all(['reference-details.json','additional-components.json'].map(async name=>JSON.parse(await readFile('data/'+name,'utf8'))))).flat();
const byCode=new Map(rows.map(row=>[row.code,row]));
const filename='supabase/seeds/expanded_catalog.sql';
const original=await readFile(filename,'utf8');
if(!original.includes('$components$'))throw new Error('Unknown seed format');
await writeFile(filename,original.replace(/\$components\$[\s\S]*?\$components\$::jsonb/,()=>'$components$'+JSON.stringify(rows,null,2)+'$components$::jsonb'));
const enrichmentFile='supabase/seeds/catalog_enrichment.sql';
const enrichment=await readFile(enrichmentFile,'utf8');
const match=enrichment.match(/\$details\$([\s\S]*?)\$details\$::jsonb/);if(!match)throw new Error('Unknown enrichment format');
const changes=JSON.parse(match[1]).map(row=>{const source=byCode.get(row.code);if(!source)throw new Error('Unknown reference '+row.code);return {...row,image_url:source.image_url,image_caption:source.image_caption};});
await writeFile(enrichmentFile,enrichment.replace(/\$details\$[\s\S]*?\$details\$::jsonb/,()=>'$details$'+JSON.stringify(changes,null,2)+'$details$::jsonb'));
console.log('Updated local seed metadata for '+rows.length+' references; no database contacted');
