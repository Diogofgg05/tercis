import type { BudgetStatus } from '../types';
import { STATUS_LABELS as canonicalLabels } from '../domain/workflow';
import {Badge} from './WorkspaceUI';
import type {Tone} from './WorkspaceUI';

const tones: Record<BudgetStatus,Tone> = {
  rascunho:'neutral',pendente_aprovacao:'warning',em_analise_tecnica:'info',aprovado:'success',
  enviado:'info',rejeitado:'danger',pedido_alteracoes:'warning',em_execucao:'primary',
  aceite:'success',expirado:'neutral',concluido:'success',
};

const STATUS_LABELS = canonicalLabels;

export function StatusBadge({status,size='md',className=''}:{status:BudgetStatus;size?:'sm'|'md';className?:string}) {
  return <Badge data-status={status} className={'quote-status-badge '+className} tone={tones[status]||'neutral'} dot size={size}>{STATUS_LABELS[status]||status}</Badge>;
}
