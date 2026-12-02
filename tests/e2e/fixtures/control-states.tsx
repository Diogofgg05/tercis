import {useState} from 'react';
import {Button} from '../../../src/components/Button';
import {FormField,FormGrid,FormSection} from '../../../src/components/FormLayout';
import {PremiumSelect} from '../../../src/components/PremiumSelect';
import {Switch} from '../../../src/components/Switch';
import {Save} from 'lucide-react';
import {WorkspaceDialog} from '../../../src/components/WorkspaceDialog';
import {Input,Textarea,Checkbox,Radio,FileInput} from '../../../src/components/Input';
import {LoadingState} from '../../../src/components/Skeleton';

/** Component QA only: production controls, deliberately illustrative states. */
export function ControlStates(){
 const [sector,setSector]=useState('industry'),[checked,setChecked]=useState(true),[enabled,setEnabled]=useState(true);
 const [dialogOpen,setDialogOpen]=useState(false);
 const [date,setDate]=useState('2026-02-28'),[fileName,setFileName]=useState('');
 return <main className="tercis-app tercis-main" data-redesigned="true" style={{display:'block',padding:24}}><section className="tercis-page" style={{maxWidth:1000,margin:'0 auto'}}>
  <header className="tercis-head"><div><p className="tercis-eyebrow">Revisão local · Dados ilustrativos</p><h1 className="tercis-title">Controlos Tercis</h1></div></header>
  <FormSection title="Campos e validação" description="Estados reais dos componentes usados na plataforma.">
   <FormGrid>
    <FormField size="lg" label="Nome do projeto"><Input className="tercis-input" placeholder="Identificação da proposta" defaultValue="Quadro de distribuição"/></FormField>
    <FormField size="lg" label="Setor de atividade"><PremiumSelect className="tercis-input" value={sector} onChange={event=>setSector(event.target.value)}><option value="">Selecionar setor</option><optgroup label="Instalações"><option value="industry">Indústria</option><option value="energy">Energia e infraestruturas</option><option value="services">Serviços técnicos, automação e manutenção de instalações</option></optgroup><optgroup label="Outros"><option value="housing">Habitação</option><option value="restricted" disabled>Opção indisponível</option></optgroup></PremiumSelect></FormField>
    <FormField size="sm" label="Quantidade"><Input className="tercis-input" type="number" defaultValue="4"/></FormField>
    <FormField size="sm" label="Data de emissão"><Input className="tercis-input" type="date" defaultValue="2026-12-01"/></FormField>
    <FormField size="lg" label="Email" error="Confirma o formato do endereço."><Input className="tercis-input" type="email" defaultValue="contacto@"/></FormField>
    <FormField size="lg" label="Custo confirmado" hint="Exemplo do estado de sucesso."><Input className="tercis-input" data-state="success" defaultValue="125,00 €"/></FormField>
    <FormField size="md" label="Campo desativado"><PremiumSelect className="tercis-input" disabled defaultValue="locked"><option value="locked">Acesso reservado</option></PremiumSelect></FormField>
    <FormField size="md" label="Referência de consulta"><Input className="tercis-input" readOnly value="ORC-2026-0001"/></FormField>
    <FormField size="full" label="Observações"><Textarea className="tercis-input" rows={3} placeholder="Informação adicional para a equipa…"/></FormField>
   </FormGrid>
  </FormSection>
  <FormSection title="Seleção e preferências"><div style={{display:'flex',flexWrap:'wrap',gap:24}}>
   <label style={{display:'flex',alignItems:'center',gap:8}}><Checkbox checked={checked} onChange={event=>setChecked(event.target.checked)}/> Incluir IVA</label>
   <label style={{display:'flex',alignItems:'center',gap:8}}><Switch aria-label="Densidade compacta" checked={enabled} onChange={event=>setEnabled(event.target.checked)}/> Densidade compacta</label>
   <fieldset style={{display:'flex',gap:12}}><legend className="sr-only">Tipo de artigo</legend><label><Radio name="article-kind" defaultChecked/> Produto</label><label><Radio name="article-kind"/> Serviço</label></fieldset>
  </div></FormSection>
  <FormSection title="Ações"><div style={{display:'flex',flexWrap:'wrap',gap:8}}><Button variant="primary"><Save size={16}/> Guardar</Button><Button>Cancelar</Button><Button variant="subtle">Consultar</Button><Button variant="ghost">Mais informação</Button><Button variant="destructive">Eliminar</Button><Button busy>A guardar</Button><Button disabled>Indisponível</Button><Button onClick={()=>setDialogOpen(true)}>Formulário em janela</Button></div></FormSection>
  <FormSection title="Calendários e ficheiros"><FormGrid>
   <FormField size="sm" label="Data limitada" hint="Entre 2024 e 2028."><Input type="date" min="2024-01-01" max="2028-12-31" value={date} onChange={event=>setDate(event.target.value)}/></FormField>
   <FormField size="sm" label="Data só de leitura"><Input type="date" readOnly value="2026-12-01"/></FormField>
   <FormField size="sm" label="Data indisponível"><Input type="date" disabled value="2026-12-01"/></FormField>
   <FormField size="full" label="Documento de teste" hint={fileName||'PDF ou imagem'}><FileInput accept="application/pdf,image/*" onChange={event=>setFileName(event.target.files?.[0]?.name||'')}/></FormField>
  </FormGrid><output aria-label="Data selecionada">{date}</output></FormSection>
  <FormSection title="Estruturas de carregamento"><LoadingState label="A carregar cartões…" variant="cards" rows={3}/></FormSection>
  <WorkspaceDialog open={dialogOpen} onClose={()=>setDialogOpen(false)} title="Opções do projeto" size="md" footer={<Button onClick={()=>setDialogOpen(false)}>Fechar</Button>}>
   <FormGrid><FormField size="full" label="Setor da janela"><PremiumSelect className="tercis-input" value={sector} onChange={event=>setSector(event.target.value)}><option value="industry">Indústria</option><option value="energy">Energia e infraestruturas</option><option value="services">Serviços técnicos</option></PremiumSelect></FormField><FormField size="lg" label="Responsável"><Input placeholder="Nome da pessoa"/></FormField><FormField size="sm" label="Prazo da janela"><Input type="date" value={date} onChange={event=>setDate(event.target.value)}/></FormField></FormGrid>
  </WorkspaceDialog>
 </section></main>;
}
