import test from 'node:test';
import assert from 'node:assert/strict';
import {stagingConfiguration,totp} from '../../scripts/lib/staging-session.mjs';
import {runStagingWriteCheck} from '../../scripts/staging-write-smoke.mjs';
const ref='abcdefghijklmnopqrst',config={TERCIS_STAGING_PROJECT_REF:ref,TERCIS_STAGING_URL:`https://${ref}.supabase.co`,TERCIS_STAGING_ANON_KEY:'test-only-public-key'};
test('staging configuration refuses production, lookalike hosts and incomplete credentials',()=>{
  assert.equal(stagingConfiguration(config).ref,ref);
  for(const patch of [
    {TERCIS_STAGING_PROJECT_REF:'kgqudzovqtuilabmzxwe',TERCIS_STAGING_URL:'https://kgqudzovqtuilabmzxwe.supabase.co'},
    {TERCIS_STAGING_URL:`https://${ref}.supabase.co.attacker.test`},
    {TERCIS_STAGING_URL:`http://${ref}.supabase.co`},
    {TERCIS_STAGING_ANON_KEY:''},
  ])assert.throws(()=>stagingConfiguration({...config,...patch}));
});
test('write runner refuses disabled writes before trying to authenticate',async()=>{
  await assert.rejects(runStagingWriteCheck({...config,TERCIS_STAGING_WRITE_ENABLED:'false'}),/not explicitly enabled/);
  await assert.rejects(runStagingWriteCheck({...config,TERCIS_STAGING_PROJECT_REF:'kgqudzovqtuilabmzxwe',TERCIS_STAGING_URL:'https://kgqudzovqtuilabmzxwe.supabase.co',TERCIS_STAGING_WRITE_ENABLED:'true'}),/production/);
});
test('staging MFA generates RFC time-based codes and refuses malformed secrets',()=>{
  const secret='GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  assert.equal(totp(secret,59000),'287082');
  assert.equal(totp(secret,1111111109000),'081804');
  for(const secret of ['', 'not/a/secret','123456789', '==='])assert.throws(()=>totp(secret,59000));
});
