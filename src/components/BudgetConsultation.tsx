import {lazy,Suspense} from 'react';
import type {Budget} from '../types';
import {WorkspaceDialog} from './WorkspaceDialog';
const Consultation=lazy(()=>import('./BudgetConsultationDialog').then(module=>({default:module.BudgetConsultationDialog})));
export function BudgetConsultationDialog(props:{budgetId:string;demoBudget?:Budget;onClose:()=>void;presentation?:'dialog'|'drawer';onOpenEditor?:(budget:Budget)=>void;responsible?:{id:string;name:string}}){
  return <Suspense fallback={<WorkspaceDialog open onClose={props.onClose} title="Consultar orçamento" size="wide" presentation={props.presentation}><p role="status">A abrir a consulta…</p></WorkspaceDialog>}><Consultation {...props}/></Suspense>;
}
