import type {EditorBudget,PanelSpecification} from '../types';
import {Input,Textarea} from '../components/Input';
import {PremiumSelect} from '../components/PremiumSelect';
import {FormField,FormGrid} from '../components/FormLayout';
import {Button} from '../components/Button';
import {panelStates,zoneKinds} from './panelLayout';
import {panelAnalysis,panelZoneSummaries,panelHours} from './panelWorkspace';
import {groupKinds} from './studio';
import type {QuoteGroupKind} from '../types';
import {downloadCsv} from '../lib/budgetCsv';
import {panelBomRows,panelStockRows} from './panelExchange';
import {formatCurrency} from '../calc';
type Props={budget:EditorBudget;panelId:string;readOnly:boolean;showCosts:boolean;team:{id:string;name:string}[];update:(patch:Partial<PanelSpecification>)=>void;onImport:()=>void};
export function PanelOperations({budget,panelId,readOnly,showCosts,team,update,onImport}:Props){
 const spec=budget.studio?.panel_specs[panelId]??{},analysis=panelAnalysis(budget,panelId),zones=panelZoneSummaries(budget,panelId),hours=panelHours(budget,panelId);
 function reorder(index:number,delta:number){const next=[...(spec.zones??[])],target=index+delta;if(target<0||target>=next.length)return;[next[index],next[target]]=[next[target],next[index]];update({zones:next});}
 return <>
  <details className="panel-operational-fields"><summary>Identificação operacional e responsabilidade</summary><fieldset disabled={readOnly}><FormGrid>
   <FormField label="Identificação única do quadro"><Input maxLength={120} value={spec.identification??''} onChange={e=>update({identification:e.target.value})}/></FormField>
   <FormField label="Fabricante do armário"><Input maxLength={120} value={spec.manufacturer??''} onChange={e=>update({manufacturer:e.target.value})}/></FormField>
   <FormField label="Estado do quadro"><PremiumSelect value={spec.state??'planning'} onChange={e=>update({state:e.target.value as PanelSpecification['state']})}>{Object.entries(panelStates).map(([v,label])=><option key={v} value={v}>{label}</option>)}</PremiumSelect></FormField>
   <FormField label="Responsável pelo quadro"><PremiumSelect value={spec.responsible_id??''} onChange={e=>update({responsible_id:e.target.value||undefined})}><option value="">Sem responsável</option>{team.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}{spec.responsible_id&&!team.some(p=>p.id===spec.responsible_id)&&<option value={spec.responsible_id}>Responsável anterior · rever atribuição</option>}</PremiumSelect></FormField>
   <FormField label="Características declaradas" size="lg"><Textarea maxLength={2000} value={spec.characteristics??''} onChange={e=>update({characteristics:e.target.value})}/></FormField>
   <FormField label="Observações do quadro" size="lg"><Textarea maxLength={2000} value={spec.observations??''} onChange={e=>update({observations:e.target.value})}/></FormField>
  </FormGrid></fieldset><p>«Preparado» é um estado operacional. Não declara aprovação técnica, conformidade ou certificação.</p></details>
  <details className="panel-zone-analysis"><summary>Contribuição por zona e rentabilidade</summary>
   <div className="qs-toolbar"><Button size="sm" disabled={readOnly||(spec.zones?.length??0)>41} onClick={()=>update({zones:[...(spec.zones??[]),...Object.entries(zoneKinds).filter(([kind])=>!spec.zones?.some(z=>z.kind===kind)).map(([kind,name])=>({id:crypto.randomUUID(),kind,name}))]})}>Adicionar zonas industriais</Button></div>
   <div className="qs-table-scroll" role="region" aria-label="Subtotais por zona" tabIndex={0}><table className="panel-zone-table"><thead><tr><th>Zona</th><th>Linhas / quantidades associadas</th>{showCosts&&<th>Custo incluído</th>}<th>Venda sem IVA</th><th>Organização</th></tr></thead><tbody>{zones.map((z,index)=><tr key={z.id}><td>{z.name}</td><td>{z.count}<small>{Object.entries(z.quantities).map(([unit,value])=>value.toLocaleString('pt-PT',{maximumFractionDigits:3})+' '+unit).join(' · ')}</small></td>{showCosts&&<td>{z.analysis.pending?'Por confirmar':formatCurrency(z.analysis.costs)}</td>}<td>{formatCurrency(z.analysis.net)}</td><td>{z.id&&<><Button size="sm" aria-label={'Subir zona '+z.name} disabled={readOnly||index===0} onClick={()=>reorder(index,-1)}>↑</Button><Button size="sm" aria-label={'Descer zona '+z.name} disabled={readOnly||index===(spec.zones?.length??0)-1} onClick={()=>reorder(index,1)}>↓</Button></>}</td></tr>)}</tbody></table></div>
   {Object.keys(hours).length>0&&<dl className="panel-hours-summary">{Object.entries(hours).map(([kind,value])=><div key={kind}><dt>{groupKinds[kind as QuoteGroupKind]}</dt><dd>{value.toLocaleString('pt-PT',{maximumFractionDigits:3})} h incluídas</dd></div>)}</dl>}
   {showCosts&&<dl className="panel-profit-summary"><div><dt>Custo total</dt><dd>{analysis.pending?'Por confirmar':formatCurrency(analysis.costs)}</dd></div><div><dt>Lucro bruto estimado</dt><dd>{analysis.pending?'Por confirmar':formatCurrency(analysis.profit)}</dd></div><div><dt>Margem sobre venda</dt><dd>{analysis.pending||analysis.margin===null?'—':analysis.margin.toLocaleString('pt-PT',{maximumFractionDigits:2})+'%'}</dd></div></dl>}
  </details>
  <details className="panel-exchange"><summary>Intercâmbio de materiais e necessidades</summary><p>CSV UTF-8, separador «;», decimais com ponto. Para EPLAN ou outra ferramenta, configure o mapeamento de campos e reveja as referências. Não exporta projeto elétrico, macros, custos ou margens.</p><div className="qs-toolbar"><Button size="sm" onClick={()=>downloadCsv(panelBomRows(budget,panelId),'tercis-quadro-bom.csv')}>Exportar BOM do quadro</Button><Button size="sm" disabled={readOnly} onClick={onImport}>Importar BOM para o quadro</Button><Button size="sm" onClick={()=>downloadCsv(panelStockRows(budget,panelId),'tercis-necessidades-quadro.csv')}>Exportar necessidades</Button></div><p>StockControl não está ligado. As necessidades incluem apenas materiais e consumíveis classificados, sem horas ou serviços; não representam stock disponível, faltas calculadas ou reservas. O TERCIS funciona sem esse serviço.</p></details>
 </>;
}
