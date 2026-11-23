import {readPreference,writePreference} from '../lib/browserStorage';
import React, { useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { isDemoAllowed, isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Profile } from '../types';
import {AuthContext} from './context';
import { DEMO_PASSWORD, DEMO_PROFILES, getDemoProfile } from '../demoData';

const DEMO_SESSION_KEY = 'tercis_demo_profile_id';

function demoSessionFor(profile: Profile): Session {
  return {
    access_token: `demo-token-${profile.id}`,
    refresh_token: `demo-refresh-${profile.id}`,
    expires_in: 60 * 60 * 24 * 365,
    expires_at: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 365,
    token_type: 'bearer',
    user: {
      id: profile.id,
      app_metadata: {},
      user_metadata: { full_name: profile.full_name },
      aud: 'authenticated',
      created_at: profile.created_at,
      email: profile.email,
    },
  } as Session;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError,setAuthError]=useState('');
  const [passwordRecovery,setPasswordRecovery]=useState(false);
  function finishPasswordRecovery(){writePreference('tercis:password-recovery',null,true);setPasswordRecovery(false);}
  const activeUserId = useRef<string | null>(null);
  const profileRequestId = useRef(0);

  async function fetchProfile(userId: string) {
    const requestId = ++profileRequestId.current;
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    if (error) throw error;
    // Ignore an old request that resolves after sign-out or a user switch.
    if (activeUserId.current === userId && requestId === profileRequestId.current) {
      const {data:platformAdmin,error:platformError}=await supabase.rpc('tercis_is_platform_admin');
      if(platformError&&platformError.code!=='PGRST202')throw platformError;
      if(activeUserId.current===userId&&requestId===profileRequestId.current){
        setProfile(data?{...data,platform_admin:platformAdmin===true,managed_accounts:!platformError}:null);
        setAuthError('');
        setLoading(false);
      }
    }
  }

  const fetchCurrentProfile=useRef(fetchProfile);fetchCurrentProfile.current=fetchProfile;
  useEffect(()=>{
    const refresh=()=>{
      const id=activeUserId.current;if(!isSupabaseConfigured||!id)return;
      const pending=fetchCurrentProfile.current(id),expected=profileRequestId.current;
      void pending.catch(()=>{
        if(activeUserId.current===id&&profileRequestId.current===expected){
          setAuthError('Não foi possível atualizar a sessão. Verifique a ligação e volte a abrir esta janela.');setLoading(false);
        }
      });
    };
    window.addEventListener('focus',refresh);
    return()=>window.removeEventListener('focus',refresh);
  },[]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      if (!isDemoAllowed) { setLoading(false); return; }
      const profileId = readPreference(DEMO_SESSION_KEY);
      const demoProfile = DEMO_PROFILES.find((item) => item.id === profileId) ?? null;
      if (demoProfile) {
        activeUserId.current = demoProfile.id;
        setProfile(demoProfile);
        setSession(demoSessionFor(demoProfile));
      }
      setLoading(false);
      return;
    }

    let disposed = false;
    let eventReceived = false;
    function applySession(nextSession: Session | null) {
      if (disposed) return;
      const nextId = nextSession?.user.id ?? null;
      setPasswordRecovery(Boolean(nextId&&readPreference('tercis:password-recovery',true)===nextId));
      if(!nextId)writePreference('tercis:password-recovery',null,true);
      const changedUser = activeUserId.current !== nextId;
      activeUserId.current = nextId;
      if (changedUser) {
        profileRequestId.current++;
        setProfile(null);
        setAuthError('');setLoading(Boolean(nextSession));
      }
      setSession(nextSession);
      if (nextSession) {
        // A prior request must never clear a fresher session's profile.
        const expectedRequestId = profileRequestId.current + 1;
        void fetchProfile(nextSession.user.id).catch(() => {
          if (!disposed && activeUserId.current === nextId
              && profileRequestId.current === expectedRequestId){
            if(changedUser)setProfile(null);
            setAuthError('Não foi possível verificar o perfil. Verifique a ligação e tente novamente.');
          }
        }).finally(() => {
          if (!disposed && activeUserId.current===nextId && profileRequestId.current===expectedRequestId) setLoading(false);
        });
      } else {
        setProfile(null);
        setLoading(false);
        setAuthError('');
      }
    }

    // INITIAL_SESSION / SIGNED_IN may arrive before getSession() finishes.
    // The most recent auth event takes priority over the bootstrap response.
    void supabase.auth.getSession().then(({ data: { session },error }) => {
      if(error)throw error;
      if (!eventReceived) applySession(session);
    }).catch(() => {
      if (!eventReceived && !disposed) {
        activeUserId.current = null;
        profileRequestId.current++;
        setSession(null);
        setProfile(null);
        setLoading(false);
        setAuthError('Não foi possível recuperar a sessão. Verifique a ligação e tente novamente.');
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if(event==='PASSWORD_RECOVERY'&&session){writePreference('tercis:password-recovery',session.user.id,true);}
      eventReceived = true;
      applySession(session);
      if(event==='PASSWORD_RECOVERY'&&session)setPasswordRecovery(true);
    });

    const pendingRequests = profileRequestId;
    return () => {
      disposed = true;
      activeUserId.current = null;
      pendingRequests.current++;
      subscription.unsubscribe();
    };
  }, []);

  async function signIn(email: string, password: string): Promise<string | null> {
    if (!isSupabaseConfigured) {
      if (!isDemoAllowed) return 'O Supabase não está configurado. Contacte a administração.';
      const demoProfile = getDemoProfile(email, password);
      if (!demoProfile) return `Credenciais demo inválidas. Use admin@tercis.pt, tecnico@tercis.pt ou cliente@tercis.pt com a senha ${DEMO_PASSWORD}.`;
      if(!writePreference(DEMO_SESSION_KEY,demoProfile.id))return 'O armazenamento do navegador est'+String.fromCharCode(225)+' bloqueado. Permita o armazenamento para iniciar a demonstra'+String.fromCharCode(231,227)+'o.';
      activeUserId.current = demoProfile.id;
      setProfile(demoProfile);
      setSession(demoSessionFor(demoProfile));
      return null;
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error?.message ?? null;
  }

  async function signUp(email: string, password: string, fullName: string): Promise<string | null> {
    if (!isSupabaseConfigured) {
      if (!isDemoAllowed) return 'O Supabase não está configurado.';
      return 'O registo está indisponível em modo demonstração. Utilize uma das contas de exemplo ou configure o Supabase.';
    }
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    });
    return error?.message ?? null;
  }

  async function signOut() {
    if (!isSupabaseConfigured) {
      writePreference(DEMO_SESSION_KEY,null);
      activeUserId.current = null;
      profileRequestId.current++;
      setProfile(null);
      setSession(null);
      return;
    }
    try {
      const {error}=await supabase.auth.signOut();
      if(error)throw error;
    }catch{
      setAuthError('Não foi possível terminar a sessão. Verifique a ligação e tente novamente.');
    }
  }

  async function refreshProfile() {
    if (session) await fetchProfile(session.user.id);
  }

  return (
    <AuthContext.Provider value={{ session, profile, loading, signIn, signUp, signOut, refreshProfile, passwordRecovery,finishPasswordRecovery,demoMode: !isSupabaseConfigured && isDemoAllowed }}>
      {authError&&<div role="alert" className="tercis-note">{authError}</div>}
      {children}
    </AuthContext.Provider>
  );
}
