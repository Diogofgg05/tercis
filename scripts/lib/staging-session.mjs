import {createClient} from '@supabase/supabase-js';
import {createHmac} from 'node:crypto';

export function required(name,env=process.env){
  if(!env[name])throw Error('Required staging setting missing: '+name);
  return env[name];
}
export function stagingConfiguration(env=process.env){
  const ref=required('TERCIS_STAGING_PROJECT_REF',env),url=required('TERCIS_STAGING_URL',env);
  if(!/^[a-z0-9]{20}$/.test(ref)||url!==`https://${ref}.supabase.co`||ref==='kgqudzovqtuilabmzxwe')
    throw Error('Refusing a production or unconfirmed staging origin');
  return {ref,url,key:required('TERCIS_STAGING_ANON_KEY',env)};
}
export function totp(secret,timestamp=Date.now()){
  const value=secret.toUpperCase().replace(/\s/g,'');
  if(!/^[A-Z2-7]+=*$/.test(value))throw Error('Invalid staging TOTP secret');
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567',bytes=[];
  let bits=0,accumulator=0;
  for(const char of value.replace(/=+$/,'')){
    accumulator=(accumulator<<5)|alphabet.indexOf(char);bits+=5;
    if(bits>=8){bits-=8;bytes.push((accumulator>>bits)&255);}
  }
  if(!bytes.length)throw Error('Empty staging TOTP secret');
  const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(timestamp/30000)));
  const digest=createHmac('sha1',Buffer.from(bytes)).update(counter).digest(),offset=digest.at(-1)&15;
  return String((digest.readUInt32BE(offset)&0x7fffffff)%1000000).padStart(6,'0');
}
export async function loginStaging(config,email,password,totpSecret){
  const client=createClient(config.url,config.key,{auth:{persistSession:false,autoRefreshToken:false}});
  try{
    const {error}=await client.auth.signInWithPassword({email,password});
    if(error)throw Error('Staging login failed: '+error.message);
    if(totpSecret){
      const {data,error:levelError}=await client.auth.mfa.getAuthenticatorAssuranceLevel();
      if(levelError)throw levelError;
      if(data.currentLevel!=='aal2'){
        const {data:factors,error:factorError}=await client.auth.mfa.listFactors();
        if(factorError)throw factorError;
        const factor=factors.totp.find(item=>item.status==='verified');
        if(!factor)throw Error('Staging administrator has no verified TOTP factor');
        const {error:verifyError}=await client.auth.mfa.challengeAndVerify({factorId:factor.id,code:totp(totpSecret)});
        if(verifyError)throw verifyError;
      }
      const assurance=await client.auth.mfa.getAuthenticatorAssuranceLevel();
      if(assurance.error||assurance.data.currentLevel!=='aal2')throw Error('Staging session did not reach AAL2');
    }
    return client;
  }catch(error){await client.auth.signOut();throw error;}
}
