import {Input} from '../components/Input';
import {useState} from 'react';
import {supabase} from '../lib/supabase';
export function PasswordRecoveryView({onComplete}:{onComplete:()=>void}) {
  const [password,setPassword]=useState(''),[confirmation,setConfirmation]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(false);
  async function submit(event:React.FormEvent){
    event.preventDefault();setError('');
    if(password.length<12){setError('Escolha uma palavra-passe com pelo menos 12 caracteres.');return;}
    if(password!==confirmation){setError('As palavras-passe não coincidem.');return;}
    setBusy(true);
    try {
      const {error:failure}=await supabase.auth.updateUser({password});if(failure)throw failure;
      setPassword('');setConfirmation('');setSaved(true);
    }catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível alterar a palavra-passe. Verifique a ligação e a validade da sessão de recuperação.');}
    finally{setBusy(false);}
  }
  return <main className="tercis-auth min-h-screen bg-slate-50 flex items-center justify-center p-4"><section className="tercis-card tercis-auth-panel w-full max-w-md p-6 space-y-4"><p className="tercis-eyebrow">Recuperação de acesso</p><h1 className="text-xl font-bold">Definir nova palavra-passe</h1>{saved?<><p role="status">Palavra-passe atualizada. A aprovação da conta e o segundo fator continuam a ser verificados no acesso.</p><button type="button" className="tercis-button tercis-button-primary" onClick={onComplete}>Continuar para a conta</button></>:<form onSubmit={event=>{void submit(event);}} className="space-y-4"><p className="text-sm text-slate-600">Utilize a sessão de recuperação para atualizar a sua palavra-passe.</p><label className="block text-sm">Nova palavra-passe<Input className="tercis-input mt-1" type="password" autoComplete="new-password" minLength={12} required disabled={busy} value={password} onChange={e=>setPassword(e.target.value)}/></label><label className="block text-sm">Confirmar palavra-passe<Input className="tercis-input mt-1" type="password" autoComplete="new-password" required disabled={busy} value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></label>{error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}<button type="submit" disabled={busy} className="tercis-button tercis-button-primary">{busy?'A guardar…':'Guardar nova palavra-passe'}</button></form>}</section></main>;
}
