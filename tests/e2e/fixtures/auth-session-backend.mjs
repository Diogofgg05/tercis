// Controlled transport for the real AuthProvider, not real Supabase identities.
export const isSupabaseConfigured=true,isDemoAllowed=false;
export const supabaseUrl='https://fixture.example.test',supabaseKey='public-fixture';
window.__authQA={emit:null,reads:[],logoutFails:false,failReads:false};
let listener=()=>{};
window.__authQA.emit=id=>listener(id?'SIGNED_IN':'SIGNED_OUT',id?{user:{id}}:null);
window.__authQA.recover=id=>listener('PASSWORD_RECOVERY',{user:{id}});
export const supabase={
  auth:{
    updateUser:async input=>{window.__authQA.passwordUpdates=(window.__authQA.passwordUpdates??0)+1;return {error:window.__authQA.passwordFails?new Error('Recovery rejected'):null,data:{user:{id:'recovering-user'}}};},
    getSession:async()=>({data:{session:null}}),
    onAuthStateChange:callback=>{listener=callback;return {data:{subscription:{unsubscribe:()=>{listener=()=>{};}}}};},
    signOut:async()=>{if(window.__authQA.logoutFails)return {error:{message:'Network failed'}};listener('SIGNED_OUT',null);return {error:null};},
  },
  from:()=>{let id;const query={select:()=>query,eq:(_key,value)=>{id=value;return query;},
    maybeSingle:()=>new Promise(resolve=>window.__authQA.reads.push({id,finish:()=>resolve(window.__authQA.failReads
      ?{data:null,error:{message:'Unavailable'}}
      :{data:{id,full_name:id,active:true,organization_id:'org-'+id,role:'collaborator'},error:null})}))};return query;},
  rpc:async()=>({data:false,error:null}),
};
