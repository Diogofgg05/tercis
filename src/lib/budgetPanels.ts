import type {BudgetPanel} from '../types';
export function panelIssues(panels:BudgetPanel[]=[],submission=false){
 const issues:{id:string;message:string}[]=[],seen=new Set<string>();
 if(panels.length>100)issues.push({id:'',message:'O orçamento pode identificar até 100 quadros.'});
 for(const panel of panels){
  const serial=panel.serial_number.trim().toLocaleUpperCase('pt-PT');
  if(!panel.name.trim())issues.push({id:panel.id,message:'Indique a designação do quadro.'});
  if(panel.name.length>120||panel.serial_number.length>120)issues.push({id:panel.id,message:'Use até 120 caracteres por campo.'});
  if(submission&&!serial)issues.push({id:panel.id,message:'Indique o número de série antes de submeter.'});
  if(serial&&seen.has(serial))issues.push({id:panel.id,message:'Este número de série já está noutro quadro deste orçamento.'});
  if(serial)seen.add(serial);
 }
 return issues;
}
