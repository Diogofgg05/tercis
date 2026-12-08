import {lazy,Suspense} from 'react';
import {AuthProvider} from './auth/AuthContext';
import {useAuth} from './auth/context';
import {PasswordRecoveryView} from './auth/PasswordRecoveryView';
import {MFAGate} from './auth/MFAGate';
import {PendingApprovalView} from './auth/PendingApprovalView';
import {UnsavedChangesDialog} from './components/UnsavedChangesDialog';
import {StudioMotion} from './design/motion';
import {isSupabaseConfigured,isDemoAllowed} from './lib/supabase';
const Workspace=lazy(()=>import('./Workspace'));
const CallProvider=lazy(()=>import('./components/CallProvider').then(module=>({default:module.CallProvider})));
const PublicView=lazy(()=>import('./views/PublicView').then(module=>({default:module.PublicView})));
// Root with auth guard
// ----------------------------------------------
function AppRoot() {
  const { session, profile, loading, demoMode,passwordRecovery,finishPasswordRecovery } = useAuth();
  if(session&&passwordRecovery)return <PasswordRecoveryView onComplete={finishPasswordRecovery}/>;

  if (!isSupabaseConfigured && !isDemoAllowed) {
    return <main className="min-h-screen flex items-center justify-center bg-inverse p-6" role="alert">
      <div className="max-w-xl bg-surface rounded-2xl p-8 shadow-xl text-ink space-y-3">
        <h1 className="text-xl font-bold">Tercis sem configuração de servidor</h1>
        <p className="text-sm">O TERCIS necessita de uma ligação ao Supabase para autenticar utilizadores e guardar os dados empresariais. Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY antes de publicar.</p>
      </div>
    </main>;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-inverse flex items-center justify-center">
        <div className="text-center">
          <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-muted text-sm">A carregar...</p>
        </div>
      </div>
    );
  }

  if (!session) return <Suspense fallback={<div className="studio-skeleton" role="status" aria-label="A abrir Tercis"><span/><span/></div>}><PublicView/></Suspense>;
  if (!demoMode && (!profile || profile.active !== true)) return <PendingApprovalView />;
  // Reset all cached customers, budgets and editor drafts when the identity
  // changes; a previous account must never flash on another account's screen.
  const workspaceKey=JSON.stringify([profile?.id,profile?.organization_id,profile?.company_id,
    profile?.role,profile?.collaborator_type,profile?.platform_admin,[...(profile?.permissions??[])].sort()]);
  return demoMode ? <Suspense fallback={<div role="status" className="studio-skeleton" aria-label="A abrir área de trabalho"><span/></div>}><Workspace key={workspaceKey}/></Suspense>
    : <MFAGate><Suspense fallback={<div role="status">A abrir serviços da empresa…</div>}><CallProvider key={workspaceKey}><Suspense fallback={<div role="status" className="studio-skeleton" aria-label="A abrir área de trabalho"><span/></div>}><Workspace key={workspaceKey}/></Suspense></CallProvider></Suspense></MFAGate>;
}

export default function App() {
  return (
    <StudioMotion><AuthProvider>
      <AppRoot />
      <UnsavedChangesDialog />
    </AuthProvider></StudioMotion>
  );
}
