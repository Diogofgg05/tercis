import {createContext,useContext} from 'react';
import type {Session} from '@supabase/supabase-js';
import type {Profile} from '../types';

export interface AuthContextValue {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string, fullName: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  demoMode: boolean;
  passwordRecovery:boolean;
  finishPasswordRecovery:()=>void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
