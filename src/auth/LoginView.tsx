import {Input} from '../components/Input';
import { useState } from 'react';
import { ArrowLeft,ArrowRight, Eye, EyeOff, ShieldCheck,FileText,Building2,CheckCheck } from 'lucide-react';
import {BrandMark} from '../design/BrandMark';
import { useAuth } from './context';
import { supabase } from '../lib/supabase';

export function LoginView({initialMode='login',onBack}:{initialMode?:'login'|'register'|'reset';onBack?:()=>void}={}) {
  const {signIn,signUp,demoMode}=useAuth();
  const [mode,setMode]=useState<'login'|'register'|'reset'>(initialMode);
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [showPassword,setShowPassword]=useState(false);
  const [name,setName]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');

  async function submit(e:React.FormEvent) {
    e.preventDefault();
    if(!email.trim()){setError('Introduza o seu email.');return;}
    if(mode!=='reset' && !password){setError('Introduza a palavra-passe.');return;}
    if(mode==='register' && (!name.trim()||password.length<12)){setError('Indique o nome e uma palavra-passe com pelo menos 12 caracteres.');return;}
    setBusy(true);setError('');setMessage('');
    try {
      if(mode==='reset') {
        if(demoMode){setError('Recuperação indisponível na demonstração.');return;}
        const {error:failure}=await supabase.auth.resetPasswordForEmail(email.trim(),{
          redirectTo:window.location.origin,
        });
        if(failure)throw failure;
        setMessage('Se existir uma conta com este email, receberá uma ligação de recuperação. Abra a ligação para definir a nova palavra-passe no ecrã de recuperação.');
        return;
      }
      const result=mode==='login'
        ? await signIn(email.trim(),password)
        : await signUp(email.trim(),password,name.trim());
      if(result)setError(result);
      else if(mode==='register')setMessage('Registo recebido. Após confirmar o email, a conta ficará pendente da aprovação por um administrador autorizado.');
    } catch(reason) {
      setError(reason instanceof Error?reason.message:'Não foi possível contactar o serviço de autenticação.');
    } finally {setBusy(false);}
  }

  return <main className="tercis-auth tercis-login-page min-h-dvh bg-canvas flex items-center justify-center px-4 py-8 sm:p-8">
    <div className="w-full max-w-[1040px] grid lg:grid-cols-[minmax(0,1.05fr)_minmax(340px,.95fr)] overflow-hidden bg-surface border border-border rounded-[24px] shadow-[0_14px_50px_rgba(30,41,59,.07)]">
      <section className="px-6 py-8 sm:p-10 lg:p-12 flex flex-col">
        {onBack&&<button type="button" className="auth-public-back" onClick={onBack}><ArrowLeft size={14}/> Conhecer o Tercis</button>}
        <div className="flex items-center gap-3 mb-10">
          <BrandMark className="tercis-login-mark"/>
          <span className="font-bold tracking-tight text-xl text-ink">Tercis</span>
          <span className="ml-auto text-[10px] uppercase tracking-[.14em] font-bold text-subtle">Workspace</span>
        </div>
        <div className="mb-7">
          <p className="tercis-eyebrow mb-2">Acesso à plataforma</p>
          <h1 className="text-3xl sm:text-[34px] leading-tight tracking-[-.04em] font-bold text-ink">{mode==='login'?'Bem-vindo de volta':mode==='reset'?'Recuperar acesso':'Criar conta'}</h1>
          <p className="text-sm text-muted mt-2 leading-6">{mode==='login'?'Aceda aos seus orçamentos, clientes e documentos.':mode==='reset'?'Enviaremos instruções para o seu email, caso exista uma conta.':'O acesso a dados empresariais depende de aprovação após o registo.'}</p>
        </div>
        <form onSubmit={e=>{void submit(e)}} className="space-y-4">
          {mode==='register' && <label className="block text-xs font-semibold text-ink">Nome completo
            <Input type="text" autoComplete="name" value={name} onChange={e=>setName(e.target.value)}
              placeholder="Nome completo" required className="tercis-input mt-2"/>
          </label>}
          <label className="block text-xs font-semibold text-ink">Email
            <Input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}
              placeholder="Email" required className="tercis-input mt-2"/>
          </label>
          {mode!=='reset' && <label className="block text-xs font-semibold text-ink">Palavra-passe
            <span className="relative block mt-2">
              <Input type={showPassword?'text':'password'} autoComplete={mode==='login'?'current-password':'new-password'}
                value={password} onChange={e=>setPassword(e.target.value)} placeholder="Senha" required
                className="tercis-input pr-12"/>
              <button type="button" onClick={()=>setShowPassword(value=>!value)}
                aria-label={showPassword?'Ocultar palavra-passe':'Mostrar palavra-passe'}
                aria-pressed={showPassword} className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg text-muted hover:bg-surface-subtle hover:text-ink">
                {showPassword?<EyeOff size={17}/>:<Eye size={17}/>}
              </button>
            </span>
          </label>}
          {error && <p role="alert" className="rounded-xl border border-danger-border bg-danger-soft text-danger-ink text-xs p-3">{error}</p>}
          {message && <p role="status" className="rounded-xl border border-border bg-selected-soft text-primary text-xs p-3">{message}</p>}
          <button type="submit" disabled={busy}
            className="tercis-button tercis-button-primary w-full min-h-[45px] text-[13px] disabled:opacity-50">
            {busy?'A validar…':mode==='login'?'Iniciar Sessão':mode==='reset'?'Enviar ligação de recuperação':'Registar e aguardar aprovação'}<ArrowRight size={17}/>
          </button>
          {!demoMode && mode==='login' && <p className="text-right text-xs">
            <button type="button" className="font-semibold text-primary hover:underline"
              onClick={()=>{setMode('reset');setError('');setMessage('');}}>Esqueceu-se da palavra-passe?</button>
          </p>}
          {!demoMode && mode==='reset' && <button type="button"
            className="w-full text-center text-xs font-semibold text-primary hover:underline"
            onClick={()=>{setMode('login');setError('');setMessage('');}}>Voltar ao início de sessão</button>}
          {!demoMode && mode!=='reset' && <p className="text-center text-xs text-muted">
            {mode==='login'?'Ainda não tem conta?':'Já tem conta?'}
            {' '}<button type="button" className="font-semibold text-primary hover:underline" onClick={()=>{setMode(mode==='login'?'register':'login');setError('');setMessage('');}}>
              {mode==='login'?'Registar':'Iniciar sessão'}
            </button>
          </p>}
        </form>
        <div className="mt-auto pt-8 text-[11px] text-subtle">Tercis · Plataforma de gestão de propostas</div>
      </section>
      <aside className="auth-context hidden lg:flex flex-col bg-canvas border-l border-border p-9">
        <div className="auth-context-label"><ShieldCheck size={16}/> O seu espaço comercial</div>
        <h2>O trabalho ligado.<br/>Os detalhes no lugar.</h2>
        <p>Da primeira referência à resposta do cliente, mantenha o contexto de cada proposta.</p>
        <div className="auth-context-features">
          {[{icon:FileText,title:'Propostas com contexto',detail:'Artigos, versões e documentos no mesmo fluxo.'},{icon:Building2,title:'Uma visão da relação',detail:'Clientes e catálogo ligados ao trabalho comercial.'},{icon:CheckCheck,title:'Cada pessoa no seu lugar',detail:'Acesso de acordo com o perfil e as permissões.'}].map(({icon:Icon,title,detail})=><article key={title}><span><Icon size={18}/></span><div><h3>{title}</h3><p>{detail}</p></div></article>)}
        </div>
        <div className="auth-context-footer">TERCIS · Plataforma de propostas comerciais</div>
      </aside>
    </div>
  </main>;
}
