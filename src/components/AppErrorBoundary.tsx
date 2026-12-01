import {Component} from 'react';
import type {ErrorInfo,ReactNode} from 'react';

export class AppErrorBoundary extends Component<{children:ReactNode},{failed:boolean}>{
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  componentDidCatch(error:Error,info:ErrorInfo){console.error('Falha na apresentação da aplicação',error,info.componentStack);}
  render(){
    if(!this.state.failed)return this.props.children;
    return <main className="tercis-auth min-h-screen grid place-items-center bg-slate-50 p-6"><section role="alert" className="tercis-auth-panel max-w-lg rounded-2xl border border-slate-200 bg-white p-7 space-y-4">
      <h1 className="text-xl font-bold">Não foi possível apresentar esta página</h1>
      <p>Volte a carregar a aplicação. As cópias locais de recuperação continuam disponíveis neste dispositivo.</p>
      <button type="button" className="tercis-button tercis-button-primary" onClick={()=>window.location.reload()}>Voltar a carregar</button>
    </section></main>;
  }
}
