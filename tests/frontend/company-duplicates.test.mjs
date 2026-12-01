import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const source=await readFile(new URL('../../src/lib/companyDuplicates.ts',import.meta.url),'utf8');
const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext}});
const {normalizeTax,normalizeEmail,findCompanyDuplicates}=await import(`data:text/javascript;base64,${Buffer.from(output.outputText).toString('base64')}`);
test('Portuguese VAT formatting and email casing resolve to the same identity',()=>{
 assert.equal(normalizeTax('pt 501.234.567'),'501234567');
 assert.equal(normalizeTax('501 234 567'),'501234567');
 assert.equal(normalizeTax('ES B12345678'),'ESB12345678');
 assert.equal(normalizeEmail(' Sales@Example.pt '),'sales@example.pt');
});
test('blank identities do not issue queries and editing excludes the current record',async()=>{
 let calls=0;
 const client={rpc:async(name,args)=>{calls++;assert.equal(name,'tercis_company_duplicate_matches');assert.equal(args.p_exclude_id,'current');return {data:[],error:null};}};
 assert.deepEqual(await findCompanyDuplicates(client,'',''),[]);
 assert.equal(calls,0);
 await findCompanyDuplicates(client,'501234567','','current');assert.equal(calls,1);
});
test('failed or malformed duplicate checks cannot silently become no matches',async()=>{
 for(const response of [{error:{message:'offline'},data:null},{data:null},{data:[{id:'x',name:'X',matched_tax:false,matched_email:false}]}])
  await assert.rejects(findCompanyDuplicates({rpc:async()=>response},'501234567',''));
 const match={id:'x',name:'X',matched_tax:true,matched_email:false,active:false};
 assert.deepEqual(await findCompanyDuplicates({rpc:async()=>({data:[match]})},'501234567',''),[match]);
});
