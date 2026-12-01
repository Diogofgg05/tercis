// Writes only a disposable, unsent draft in an explicitly enabled STAGING project.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
import {required,stagingConfiguration,loginStaging} from './lib/staging-session.mjs';

export async function runStagingWriteCheck(env=process.env){
  const config=stagingConfiguration(env);
  if(required('TERCIS_STAGING_WRITE_ENABLED',env)!=='true')throw Error('Staging writes were not explicitly enabled');
  const clients=[];
  const login=async prefix=>{
    const client=await loginStaging(config,required(prefix+'_EMAIL',env),required(prefix+'_PASSWORD',env),prefix.endsWith('CLIENT')?undefined:required(prefix+'_TOTP_BASE32',env));
    clients.push(client);return client;
  };
  let admin,created=false;
  const id=randomUUID(),name='[STAGING WRITE CHECK] '+id;
  try{
    admin=await login('TERCIS_STAGING_ADMIN');
    const {data:userData,error:userError}=await admin.auth.getUser();
    if(userError||!userData.user)throw Error('Staging admin session is invalid');
    const actor=userData.user.id,org=required('TERCIS_STAGING_TEST_ORGANIZATION_ID',env);
    const {data:profile,error:profileError}=await admin.from('profiles').select('organization_id,active,role').eq('id',actor).single();
    if(profileError||!profile?.active||profile.organization_id!==org||!['admin','company_admin'].includes(profile.role))throw Error('Wrong staging administrator or organization');
    const load=async file=>{
      const source=await readFile(new URL('../src/lib/'+file,import.meta.url),'utf8');
      const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
      return import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
    };
    const {saveBudgetCompatible}=await load('budgetSave.ts'),{readBudgetForOpen}=await load('budgetRead.ts');
    const date=new Date().toISOString().slice(0,10);
    const header={id,name,ref:'STAGING',organization_id:org,created_by:actor,assigned_to:actor,company_id:null,status:'rascunho',version:1,date,valid_until:date,include_tax:false,tax_rate:23,notes:'Disposable automated staging check',panels:[],commercial_document:{}};
    const lines=[{id:randomUUID(),code:'STAGING-CHECK',description:'Synthetic precision check',quantity:100,unit_cost:100,margin:12.3456,discount:0}];
    const first=await saveBudgetCompatible(admin,header,lines,false);
    if(first.error)throw Error('Real save API failed: '+first.error.message);
    created=true;
    assert.equal(first.data?.id,id);assert.ok(Number.isSafeInteger(first.data.version));
    const saved=await readBudgetForOpen(admin,id,false);
    assert.equal(saved.version,first.data.version);assert.equal(saved.items[0].margin,12.3456);
    const simultaneous=await Promise.all(['A','B'].map(label=>saveBudgetCompatible(admin,{...header,name:name+' '+label,version:saved.version},lines,false)));
    assert.equal(simultaneous.filter(result=>!result.error).length,1,'Exactly one concurrent save must commit');
    assert.equal(simultaneous.find(result=>result.error)?.error.code,'40001','The losing save must be a version conflict');
    const current=await readBudgetForOpen(admin,id,false);
    assert.equal(current.version,saved.version+1);
    const failed=await saveBudgetCompatible(admin,{...header,name:name+' INVALID',version:current.version},[{...lines[0],quantity:-1}],false);
    assert.ok(failed.error,'Invalid line must fail');
    const unchanged=await readBudgetForOpen(admin,id,false);
    assert.equal(unchanged.name,current.name);assert.equal(unchanged.version,current.version);
    assert.deepEqual(unchanged.items,current.items,'Failed save must not lose lines');
    const other=await login('TERCIS_STAGING_OTHER_ADMIN');
    const foreign=await other.from('budgets').select('id').eq('id',id);
    if(!foreign.error)assert.deepEqual(foreign.data,[],'Foreign tenant read must be denied');
    const foreignWrite=await saveBudgetCompatible(other,{...header,version:current.version},lines,false);
    assert.ok(foreignWrite.error,'Foreign tenant save must be denied');
    const customer=await login('TERCIS_STAGING_CLIENT');
    const unpublished=await customer.rpc('tercis_client_quote',{p_budget_id:id});
    assert.ok(unpublished.error||unpublished.data===null,'Customer must not see an unpublished draft');
    assert.ok((await saveBudgetCompatible(customer,{...header,version:current.version},lines,false)).error,'Customer cannot write an internal draft');
    console.log('STAGING WRITE PASS: real Auth/MFA, canonical save/read, four-decimal precision, concurrent conflict, rollback and tenant/customer denial');
  }finally{
    try{
      if(created&&admin){
        // Delete only this run's UUID, owner and unsent draft, never a seeded fixture.
        const {data,error}=await admin.from('budgets').delete().eq('id',id).eq('created_by',(await admin.auth.getUser()).data.user.id).eq('status','rascunho').is('sent_at',null).select('id');
        if(error||data?.length!==1)throw Error('Disposable staging draft cleanup failed; inspect run ID '+id);
      }
    }finally{await Promise.all(clients.map(client=>client.auth.signOut()));}
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  runStagingWriteCheck().catch(error=>{console.error(error instanceof Error?error.message:'Staging write check failed');process.exitCode=1;});
}
