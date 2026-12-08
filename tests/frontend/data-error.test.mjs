import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const compiled=ts.transpileModule(await readFile(new URL('../../src/lib/dataError.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText;
const {dataErrorMessage,dataErrorDiagnostic}=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'));
test('plain Supabase errors retain useful detail instead of a generic loading failure',()=>{
 assert.equal(dataErrorMessage({message:'O documento mudou.'},'Falha genérica'),'O documento mudou.');
 assert.equal(dataErrorMessage(new Error('Falha de validação'),'Falha genérica'),'Falha de validação');
 assert.equal(dataErrorMessage(null,'Erro de clientes'),'Erro de clientes');
});
test('missing schemas, permissions, expired sessions, timeouts and networks have distinct recovery instructions',()=>{
 assert.match(dataErrorMessage({code:'42703',message:'column companies.merged_into_id does not exist'},''),/atualização da base de dados/);
 assert.match(dataErrorMessage({code:'PGRST202'},''),/atualização/);
 for(const code of ['PGRST200','PGRST201'])assert.match(dataErrorMessage({code},''),/relacionar/);
 assert.deepEqual(dataErrorDiagnostic({code:'PGRST200',message:'Relationship unavailable',details:'tables',hint:'check relation',access_token:'secret'}),{code:'PGRST200',message:'Relationship unavailable',details:'tables',hint:'check relation'});
 assert.match(dataErrorMessage({code:'42501'},''),/permissões/);
 assert.match(dataErrorMessage({code:'PGRST301'},''),/sessão expirou/);
 assert.match(dataErrorMessage({code:'57014'},''),/demorou demasiado/);
 assert.match(dataErrorMessage(new TypeError('Failed to fetch'),''),/ligação/);
});
