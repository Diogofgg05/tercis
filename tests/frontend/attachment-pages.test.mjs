import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const source=await readFile(new URL('../../src/lib/attachmentPages.ts',import.meta.url),'utf8');
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});
const {readAttachmentPage}=await import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'));
test('attachment cursors reach every file beyond 100 despite equal timestamps and a lower API cap',async()=>{
 const rows=Array.from({length:131},(_,i)=>({id:String(i).padStart(4,'0'),created_at:'2026-11-21T12:00:00Z',budget_id:'quote-a'}));
 rows.push({id:'9999',created_at:'2026-11-21T12:00:00Z',budget_id:'foreign'});
 const client={from(table){assert.equal(table,'budget_attachments');let budget,cursor;
  const query={select:(_fields,options)=>{assert.equal(options.count,'exact');return query;},eq:(field,value)=>{assert.equal(field,'budget_id');budget=value;return query;},order:()=>query,limit:()=>query,or:value=>{cursor=value.match(/id.lt.([^)]*)/)[1];return query;},then(resolve){const matching=rows.filter(row=>row.budget_id===budget&&(!cursor||row.id<cursor)).sort((a,b)=>b.id.localeCompare(a.id));return Promise.resolve({data:matching.slice(0,23),count:matching.length,error:null}).then(resolve);}};return query;}};
 const found=[];let cursor;
 for(let page=0;page<10;page++) {const result=await readAttachmentPage(client,'quote-a',cursor);found.push(...result.items);if(!result.more)break;cursor=found.at(-1);}
 assert.equal(found.length,131);assert.equal(new Set(found.map(row=>row.id)).size,131);assert.ok(found.every(row=>row.budget_id==='quote-a'));
});
test('attachment failures and absent totals never become a successful truncated page',async()=>{
 for(const result of [{data:[],count:null,error:null},{data:[],count:4,error:null},{data:null,count:0,error:new Error('Denied')}]){
  const q={select:()=>q,eq:()=>q,order:()=>q,limit:()=>q,then:resolve=>Promise.resolve(result).then(resolve)};
  await assert.rejects(readAttachmentPage({from:()=>q},'quote-a'));
 }
});
