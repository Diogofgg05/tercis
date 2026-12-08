import {PageHeader} from '../components/Layout';
import {PremiumSelect} from '../components/PremiumSelect';
import { useState } from 'react';
import { Check, ChevronRight, Info, LockKeyhole, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../auth/context';
import { ROLE_PERMISSIONS, STATUS_FLOW, STATUS_LABELS } from '../domain/workflow';
import { StatusBadge } from '../components/StatusBadge';
import type { Permission, UserRole, BudgetStatus } from '../types';

const roles: {id:UserRole;title:string;description:string}[] = [
  {id:'app_admin',title:'Administração da plataforma',description:'Gere todas as empresas e contas. Abre os espaços de trabalho com autenticação de dois fatores e registo das mudanças de empresa.'},
  {id:'company_admin',title:'Administração da empresa',description:'Gere utilizadores, clientes, catálogo, orçamentos e configurações da sua organização.'},
  {id:'admin',title:'Administrador legado',description:'Papel antigo com privilégios amplos. Deve ser migrado para uma função com organização definida.'},
  {id:'collaborator',title:'Colaborador',description:'Cria, edita e submete orçamentos atribuídos, sem os aprovar nem gerir contas por defeito.'},
  {id:'client',title:'Cliente',description:'Consulta os orçamentos autorizados e pode responder às propostas enviadas, sem editar preços ou margens.'},
];
const permissions: {id:Permission;label:string}[] = [
  {id:'manage_platform',label:'Administrar plataforma'},
  {id:'manage_company',label:'Gerir empresa'},
  {id:'manage_users',label:'Gerir utilizadores'},
  {id:'manage_clients',label:'Gerir clientes'},
  {id:'manage_catalog',label:'Gerir catálogo'},
  {id:'manage_settings',label:'Alterar definições'},
  {id:'create_budgets',label:'Criar e editar orçamentos'},
  {id:'submit_budgets',label:'Submeter para aprovação'},
  {id:'approve_budgets',label:'Aprovar/rejeitar'},
  {id:'send_budgets',label:'Enviar ao cliente'},
  {id:'view_reports',label:'Consultar relatórios'},
  {id:'manage_attachments',label:'Gerir anexos'},
];
const lifecycle: BudgetStatus[] = [
  'rascunho','pendente_aprovacao','em_analise_tecnica','aprovado','enviado',
  'aceite','em_execucao','concluido',
];

export function AccessView() {
  const {profile,demoMode} = useAuth();
  const [selectedRole,setSelectedRole] = useState<UserRole>(profile?.platform_admin?'app_admin':profile?.role ?? 'company_admin');
  const [selectedStatus,setSelectedStatus] = useState<BudgetStatus>('rascunho');
  const activeRole=roles.find(role=>role.id===selectedRole) ?? roles[1];
  return <div className="tercis-page access-page space-y-4">
    <PageHeader className="tercis-head">
      <div><div className="tercis-eyebrow">Tercis / Segurança</div>
        <h1 className="tercis-title">Perfis e permissões</h1>
        <p className="tercis-subtitle">Quem pode consultar, criar, aprovar e gerir informação.</p>
      </div>
      <div className="tercis-badge bg-selected-soft text-primary border border-border inline-flex items-center gap-2"><ShieldCheck size={14}/> Política de base</div>
    </PageHeader>

    <details className="tercis-note access-policy-note"><summary><Info size={15}/> Como funcionam as permissões</summary><div className="flex gap-3 items-start mt-2">
      <Info size={17} className="shrink-0 mt-0.5"/>
      <div><strong>Regra fundamental:</strong> os controlos desta página mostram a política prevista na aplicação.
        O acesso depende do papel, das permissões individuais e da empresa a que a conta pertence.
        {demoMode && ' Nesta sessão os dados são de demonstração.'}
      </div>
    </div></details>

    <section aria-label="Escolher papel para consultar permissões">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div><h2 className="tercis-card-title">Papéis de utilizador</h2>
          <p className="text-[11px] text-muted mt-1">Selecione um papel para consultar as capacidades e o fluxo de trabalho.</p></div>
      </div>
      <div className="access-role-picker hidden md:grid gap-2">
        {roles.map(role=><button type="button" key={role.id}
          onClick={()=>setSelectedRole(role.id)} aria-pressed={selectedRole===role.id}
          className={'tercis-card tercis-workspace-interactive access-role-option p-3 text-left '+(selectedRole===role.id?'ring-2 ring-border bg-selected-soft/40':'')}>
          <div className="flex items-center justify-between gap-2">
            <strong className="text-xs text-ink">{role.title}</strong>
            {profile?.role===role.id && <span className="tercis-badge bg-selected-soft text-primary">O teu papel</span>}
          </div>
          <span className="text-[11px] text-primary font-semibold inline-flex items-center gap-1">
            {ROLE_PERMISSIONS[role.id].length} capacidades <ChevronRight size={14}/>
          </span>
        </button>)}
      </div>
      <p className="hidden md:block text-xs text-muted mt-2">{activeRole.description}</p>
      <div className="md:hidden tercis-card p-3">
        <label htmlFor="access-role" className="tercis-form-label">Papel a consultar</label>
        <PremiumSelect id="access-role" className="tercis-input mt-2" value={selectedRole}
          onChange={event=>setSelectedRole(event.target.value as UserRole)}>
          {roles.map(role=><option key={role.id} value={role.id}>{role.title}</option>)}
        </PremiumSelect>
        <p className="text-xs text-muted mt-3 leading-5">{activeRole.description}</p>
      </div>
    </section>

    <section className="tercis-card overflow-hidden">
      <div className="tercis-card-header"><h2 className="tercis-card-title">Matriz de permissões de base</h2>
        <p className="text-xs text-muted mt-1">Permissões individuais podem ser adicionais; contas inativas não têm acesso.</p>
      </div>
      <div className="md:hidden p-4">
        <p className="text-xs text-muted mb-3">Papel selecionado: <strong>{activeRole.title}</strong></p>
        <div className="grid gap-2">
          {permissions.map(permission=>{
            const granted=ROLE_PERMISSIONS[selectedRole].includes(permission.id);
            return <div key={permission.id} className="flex items-center gap-3 rounded-xl bg-surface border border-border px-3 py-3">
              <span className={'w-7 h-7 shrink-0 rounded-lg grid place-items-center '+(granted?'bg-selected-soft text-success-ink':'bg-surface-subtle text-subtle')}>
                {granted?<Check size={15}/>:<X size={15}/>}
              </span>
              <span className="text-[12px] text-ink flex-1">{permission.label}</span>
              <span className={'text-[10px] font-semibold '+(granted?'text-success-ink':'text-muted')}>
                {granted?'Permitido':'Não permitido'}
              </span>
            </div>;
          })}
        </div>
      </div>
      <div className="hidden md:block overflow-x-auto" tabIndex={0} role="region" aria-label="Comparação de permissões por papel">
        <table className="tercis-table min-w-[860px]">
          <thead><tr><th scope="col" className="min-w-[230px]">Funcionalidade</th>
            {roles.map(role=><th scope="col" key={role.id}
              className={'text-center '+(role.id===selectedRole?'bg-selected-soft text-primary':'')}>
              {role.id==='admin'?'Admin legado':role.title}
            </th>)}</tr></thead>
          <tbody>{permissions.map(perm=><tr key={perm.id}>
            <th scope="row" className="font-medium text-ink text-left">{perm.label}</th>
            {roles.map(role=><td key={role.id} className={'text-center '+(role.id===selectedRole?'bg-selected-soft/40':'')}>
              {ROLE_PERMISSIONS[role.id].includes(perm.id)
                ? <Check size={17} className="text-success-ink mx-auto" aria-label="Permitido"/>
                : <span className="text-on-primary-muted" aria-label="Não permitido">—</span>}
            </td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </section>

    <details className="tercis-card access-lifecycle overflow-hidden">
      <summary className="tercis-card-header"><h2 className="tercis-card-title">Ciclo de vida dos orçamentos</h2>
        </summary>
      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="Consultar estado do orçamento">
          {lifecycle.map(status=><button type="button" key={status}
            aria-pressed={status===selectedStatus} onClick={()=>setSelectedStatus(status)}
            className={'rounded-xl px-2 py-1.5 border transition-colors '+(status===selectedStatus?'border-border bg-selected-soft':'border-border hover:border-border bg-surface')}>
            <StatusBadge status={status} size="sm"/>
          </button>)}
        </div>
        <div className="rounded-xl bg-canvas border border-border p-3.5 mb-4">
          <p className="text-[11px] font-semibold text-primary">Próximas transições previstas</p>
          <div className="flex items-center gap-2 flex-wrap mt-2">
            <StatusBadge status={selectedStatus} size="sm"/>
            <ChevronRight size={15} className="text-subtle"/>
            {STATUS_FLOW[selectedStatus].length
              ? STATUS_FLOW[selectedStatus].map(next=><StatusBadge key={next} status={next} size="sm"/>)
              : <span className="text-[11px] text-muted">Estado final</span>}
          </div>
          <p className="text-[10px] text-muted mt-2">A transição efetiva depende da autorização do utilizador e das regras do servidor.</p>
        </div>
        <div className="grid md:grid-cols-2 gap-x-8 gap-y-3">
          {(Object.keys(STATUS_FLOW) as BudgetStatus[]).map(status=><div key={status}
            className="flex gap-3 items-start justify-between border-t border-border pt-3">
            <span className="text-xs font-semibold text-ink">{STATUS_LABELS[status]}</span>
            <span className="text-[11px] leading-5 text-muted text-right max-w-[65%]">
              {(STATUS_FLOW[status].length ? STATUS_FLOW[status].map(next=>STATUS_LABELS[next]).join(' · ') : 'Estado final')}
            </span>
          </div>)}
        </div>
      </div>
    </details>

    <div className="tercis-note flex gap-2 items-start"><LockKeyhole size={16} className="shrink-0 mt-0.5"/>
      <span>Apenas administradores autorizados podem aprovar contas novas. Clientes só respondem a propostas enviadas e a equipa interna não deve alterar estados sem um evento validado.</span>
    </div>
  </div>;
}
