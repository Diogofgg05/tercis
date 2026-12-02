import {Input} from '../Input';
import {PremiumSelect} from '../PremiumSelect';
import React,{memo,useEffect,useMemo,useRef,useState} from 'react';
import {ArrowDown,ArrowUp,Copy,Trash2} from 'lucide-react';
import type {EditorCatalogItem as CatalogItem,EditorBudgetItem as BudgetItem,EditorCalculatedItem as CalculatedItem} from '../../types';
import type {BudgetIssue} from '../../lib/budgetValidation';
export {StatusBadge} from '../StatusBadge';
import {formatCurrency} from '../../calc';
const inputCls='tercis-input';

export const SummaryCard = memo<{ title: string; value: string; icon: React.ReactNode; variant?: 'default' | 'dark' }>(
  ({ title, value, icon, variant = 'default' }) => {
    const bg = variant === 'dark' ? 'bg-slate-900 text-white' : 'bg-white';
    return (
      <div className={`rounded-2xl border border-slate-100 shadow-sm p-4 ${bg}`}>
        <div className="flex items-center gap-2 mb-2">
          {icon}
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">{title}</p>
        </div>
        <p className={`text-xl font-black ${variant === 'dark' ? 'text-white' : 'text-slate-800'}`}>{value}</p>
      </div>
    );
  }
);

// ---------- ComponentSelect ----------
export const ComponentSelect = memo<{ options: CatalogItem[]; value: CatalogItem | null; loading?: boolean; unavailable?: boolean; onChange: (v: CatalogItem | null) => void }>(
  ({ options, value, loading = false, unavailable = false, onChange }) => {
    const grouped = useMemo(() => {
      const g = new Map<string, CatalogItem[]>();
      options.forEach(o => {
        const cat = o.category || 'Sem Categoria';
        const items = g.get(cat) ?? [];
        items.push(o);
        g.set(cat, items);
      });
      return g;
    }, [options]);

    return (
      <PremiumSelect
        id="quote-catalog-component"
        aria-label="Componente do catálogo"
        className={inputCls+' quote-component-select'}
        disabled={loading || unavailable || !options.length}
        aria-busy={loading}
        value={value?.id ?? ''}
        onChange={e => onChange(options.find(o => o.id === e.target.value) ?? null)}
      >
        <option value="">{loading ? 'A pesquisar artigos…' : unavailable ? 'Catálogo indisponível' : !options.length ? 'Nenhum artigo encontrado' : 'Selecionar componente…'}</option>
        {Array.from(grouped, ([cat, items]) => (
          <optgroup key={cat} label={cat}>
            {items.map(o => (
              <option key={o.id} value={o.id} title={`${o.code} — ${o.description}`}>{o.code} - {o.description}{o.price_pending?' · indicar custo':o.is_custom ? ' ⭐' : ''}</option>
            ))}
          </optgroup>
        ))}
      </PremiumSelect>
    );
  }
);

// Keep intermediate decimal text ("1,", "1.") editable until focus leaves.
export const QuantityField = memo<{
  value: number;
  onCommit: (quantity: number) => void;
  className?: string;
  label: string;
  invalid?:boolean;
}>(({ value, onCommit, className = '', label,invalid=false }) => {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);

  const commit = () => {
    const parsed = Number(draft.trim().replace(',', '.'));
    const next = Number.isFinite(parsed) && parsed > 0
      ? Math.max(0.001, Math.min(9999999.999, Math.round(parsed * 1000) / 1000))
      : value;
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };

  return (
    <Input bare type="text" inputMode="decimal" aria-label={label} aria-invalid={invalid}
      value={draft} onChange={event => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
      className={className}
    />
  );
});

// ---------- ItemsTable ----------
function ItemEditor({item,issues,onUpdate}:{item:CalculatedItem;issues:BudgetIssue[];onUpdate:(id:string,field:keyof BudgetItem,value:string|number)=>void}){
  const disclosure=useRef<HTMLDetailsElement>(null);
  const needsAttention=Boolean(item.price_pending||issues.some(issue=>issue.itemId===item.id));
  // Open problems for review, but keep the user's disclosure open after a fix.
  useEffect(()=>{if(needsAttention&&disclosure.current)disclosure.current.open=true;},[needsAttention]);
  return <details ref={disclosure} className="mt-2"><summary className="text-xs text-blue-700 cursor-pointer">Editar artigo</summary><div className="quote-item-edit-fields mt-2">
    <label className="text-xs">Descrição<Input aria-label={'Descrição de '+(item.code||item.id)} aria-invalid={issues.some(issue=>issue.itemId===item.id&&issue.field==='description')} className="tercis-input" value={item.description} onChange={event=>onUpdate(item.id,'description',event.target.value)}/></label>
    {(['unit_cost','margin','discount'] as const).map(field=><label className="text-xs" key={field}>{field==='unit_cost'?'Custo confirmado (€)':field==='margin'?'Acréscimo (%)':'Desconto (%)'}<Input aria-label={field+' de '+(item.code||item.id)} aria-invalid={Boolean(field==='unit_cost'&&item.price_pending)||issues.some(issue=>issue.itemId===item.id&&issue.field===field)} className="tercis-input" type="number" min={0} max={field==='discount'?100:undefined} step="0.0001" value={item[field]} onChange={event=>onUpdate(item.id,field,event.target.value===''?(field==='unit_cost'?'':0):Number(event.target.value))}/></label>)}
  </div></details>;
}

export const ItemsTable = memo<{ items: CalculatedItem[]; issues?:BudgetIssue[]; onRemove: (id: string) => void; onDuplicate?:(id:string)=>void;onMove?:(id:string,direction:-1|1)=>void;onUpdate: (id: string, f: keyof BudgetItem, v: string | number) => void }>(
  ({ items, issues=[], onRemove, onUpdate,onDuplicate,onMove }) => (
    <div className="quote-items-scroll overflow-x-auto" role="region" aria-label="Itens do orçamento" tabIndex={0}>
      <table className="min-w-full text-sm">
        <thead className="bg-slate-50 border-b border-slate-100">
          <tr>
            <th className="p-3 text-left font-semibold text-slate-600">Código</th>
            <th className="p-3 text-left font-semibold text-slate-600">Descrição</th>
            <th className="p-3 text-right font-semibold text-slate-600">Qtd</th>
            <th className="p-3 text-right font-semibold text-slate-600">Unitário</th>
            <th className="p-3 text-right font-semibold text-slate-600">Total</th>
            <th className="p-3 text-center font-semibold text-slate-600">Ações</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item,index) => (
            <tr key={item.id} data-validation-field={'item-'+item.id} className="border-b border-slate-100 hover:bg-slate-50">
              <td className="p-3 font-mono text-xs">{item.code}</td>
              <td className="p-3"><span className="quote-line-description">{item.description}</span>{item.notes&&<small className="quote-line-note">{item.notes}</small>}
                {issues.filter(issue=>issue.itemId===item.id).map(issue=><p role="alert" key={issue.field} className="text-xs text-rose-700 mt-1">{issue.message}</p>)}
                <ItemEditor item={item} issues={issues} onUpdate={onUpdate}/>
              </td>
              <td data-label="Quantidade" className="p-3 text-right">
                <QuantityField
                   value={item.quantity}
                   invalid={issues.some(issue=>issue.itemId===item.id&&issue.field==='quantity')}
                   onCommit={next => onUpdate(item.id, 'quantity', next)}
                   label={`Quantidade de ${item.description || item.code}`}
                   className="w-20 px-2 py-1 border rounded text-right"
                 />
              </td>
              <td data-label="Unitário" className="p-3 text-right">{formatCurrency(item.finalPrice)}</td>
              <td data-label="Total" className="p-3 text-right font-semibold">{formatCurrency(item.totalPrice)}</td>
              <td className="p-3 text-center">
                <div className="quote-item-reorder">
                {onMove&&<><button type="button" disabled={index===0} title="Mover para cima" aria-label={'Mover para cima '+(item.code||item.description)} onClick={()=>onMove(item.id,-1)}><ArrowUp size={14}/></button><button type="button" disabled={index===items.length-1} title="Mover para baixo" aria-label={'Mover para baixo '+(item.code||item.description)} onClick={()=>onMove(item.id,1)}><ArrowDown size={14}/></button></>}
                {onDuplicate&&<button type="button" title="Duplicar linha" aria-label={'Duplicar linha '+(item.code||item.description)} onClick={()=>onDuplicate(item.id)}><Copy size={14}/></button>}
                <button type="button" title="Remover linha" aria-label={'Remover '+(item.description||item.code)} onClick={() => onRemove(item.id)} className="is-danger">
                  <Trash2 size={16} />
                </button></div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
);
