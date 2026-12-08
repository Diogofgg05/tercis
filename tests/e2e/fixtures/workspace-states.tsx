import {useState} from 'react';
import {FileText,Info,MessageSquare,TrendingUp,Users} from 'lucide-react';
import {MetricCard,Badge,NotificationItem,SegmentedControl} from '../../../src/components/WorkspaceUI';
import {IconButton} from '../../../src/components/IconButton';
import {WorkspaceDialog} from '../../../src/components/WorkspaceDialog';
import {Button} from '../../../src/components/Button';

/** Production components; all values are explicitly illustrative for visual QA. */
export function WorkspaceStates(){
 const [view,setView]=useState('table'),[open,setOpen]=useState(false),[action,setAction]=useState('');
 return <main className="tercis-app tercis-main" data-redesigned="true" style={{display:'block',padding:24}}><div className="tercis-page" style={{maxWidth:1040,margin:'auto'}}>
  <header className="tercis-head"><div><p className="tercis-eyebrow">Revisão local · Dados ilustrativos</p><h1 className="tercis-title">Componentes do espaço de trabalho</h1></div></header>
  <section className="workspace-state-metrics"><MetricCard label="Volume orçamentado" value="21 254,40 €" hint="Valor ilustrativo para revisão visual" icon={<TrendingUp size={17}/>} tone="primary"/><MetricCard label="Documentos" value={8} hint="Abrir a ação de teste" icon={<FileText size={17}/>} onClick={()=>setAction('Documentos consultados')}/><MetricCard label="Perfis ativos" value={3} icon={<Users size={17}/>} tone="success" compact/></section>
  <section className="workspace-state-section"><h2>Estados e seleção</h2><div className="workspace-state-badges">{(['neutral','primary','success','warning','danger','info'] as const).map(tone=><Badge key={tone} tone={tone} dot>{tone}</Badge>)}</div><SegmentedControl label="Vista de teste" value={view} onChange={setView} options={[{value:'table',label:'Tabela',count:8},{value:'cards',label:'Cartões'},{value:'reserved',label:'Reservado',disabled:true}]}/><output aria-label="Vista selecionada">{view}</output></section>
  <section className="workspace-state-section"><h2>Ações e contexto</h2><div className="workspace-state-actions"><IconButton label="Informação de teste" tooltip="Informação contextual sem retirar o foco" onClick={()=>setOpen(true)}><Info size={18}/></IconButton><IconButton label="Ação indisponível" disabled><Info size={18}/></IconButton><Button onClick={()=>setOpen(true)}>Abrir janela</Button></div></section>
  <section className="workspace-state-section"><h2>Notificações</h2><div className="notification-list"><NotificationItem icon={<FileText size={19}/>} tone="neutral" title="Documento em edição" detail="Exemplo de apresentação. Os rascunhos reais mantêm o fluxo de recuperação existente." onClick={()=>setAction('Documento consultado')}/><NotificationItem icon={<MessageSquare size={19}/>} title="Nova mensagem" detail="Texto de teste suficientemente longo para verificar a legibilidade e a distribuição do conteúdo num ecrã pequeno." meta="12:30" onClick={()=>setAction('Mensagem consultada')}/></div></section>
  <output aria-label="Última ação">{action}</output>
  <WorkspaceDialog open={open} onClose={()=>setOpen(false)} title="Contexto da ação" size="sm" footer={<Button onClick={()=>setOpen(false)}>Fechar</Button>}><p>O foco e o botão original são preservados.</p></WorkspaceDialog>
 </div></main>;
}
