import React,{memo,useEffect,useMemo,useState} from 'react';
import {Trash2} from 'lucide-react';
import type {BudgetStatus,CatalogItem,BudgetItem,CalculatedItem} from '../../views/BudgetEditor';
import {STATUS_LABELS} from '../../domain/workflow';
import {formatCurrency} from '../../calc';
const inputCls='tercis-input';
const STATUS_CONFIG: Record<BudgetStatus, { bg: string; text: string; dot: string }> = {
  rascunho: { bg: 'bg-slate-100', text: 'text-slate-700', dot: 'bg-slate-400' },
  em_analise_tecnica: { bg: 'bg-purple-100', text: 'text-purple-800', dot: 'bg-purple-500' },
  aprovado: { bg: 'bg-emerald-100', text: 'text-emerald-800', dot: 'bg-emerald-500' },
  rejeitado: { bg: 'bg-red-100', text: 'text-red-800', dot: 'bg-red-500' },
  em_execucao: { bg: 'bg-amber-100', text: 'text-amber-800', dot: 'bg-amber-500' },
  enviado: { bg: 'bg-blue-100', text: 'text-blue-800', dot: 'bg-blue-500' },
  concluido: { bg: 'bg-cyan-100', text: 'text-cyan-800', dot: 'bg-cyan-600' },
  pendente_aprovacao: { bg: 'bg-gray-100', text: 'text-gray-700', dot: 'bg-gray-400' },
  pedido_alteracoes: { bg: 'bg-orange-100', text: 'text-orange-700', dot: 'bg-orange-400' },
  aceite: { bg: 'bg-teal-100', text: 'text-teal-700', dot: 'bg-teal-400' },
  expirado: { bg: 'bg-red-100', text: 'text-red-700', dot: 'bg-red-400' },
};

export const StatusBadge = memo<{ status: BudgetStatus; size?: 'sm' | 'md' }>(({ status, size = 'md' }) => {
  const { bg, text, dot } = STATUS_CONFIG[status] ?? { bg: '', text: '', dot: '' };
  const sizeClasses = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm';
  return (
    <span className={`inline-flex items-center gap-1.5 ${sizeClasses} font-medium rounded-full ${bg} ${text}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
      {STATUS_LABELS[status]}
    </span>
  );
});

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
export const ComponentSelect = memo<{ options: CatalogItem[]; value: CatalogItem | null; onChange: (v: CatalogItem | null) => void }>(
  ({ options, value, onChange }) => {
    const grouped = useMemo(() => {
      const g: Record<string, CatalogItem[]> = {};
      options.forEach(o => {
        const cat = o.category || 'Sem Categoria';
        (g[cat] ??= []).push(o);
      });
      return g;
    }, [options]);

    if (!options.length) {
      return <div className="text-sm text-amber-600 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5">Nenhum componente disponível</div>;
    }

    return (
      <select
        aria-label="Componente do catálogo"
        className={inputCls}
        value={value?.id ?? ''}
        onChange={e => onChange(options.find(o => o.id === e.target.value) ?? null)}
      >
        <option value="">Selecionar componente...</option>
        {Object.entries(grouped).map(([cat, items]) => (
          <optgroup key={cat} label={cat}>
            {items.map(o => (
              <option key={o.id} value={o.id} disabled={o.price_pending}>{o.code} - {o.description}{o.price_pending?' · definir custo no catálogo':o.is_custom ? ' ⭐' : ''}</option>
            ))}
          </optgroup>
        ))}
      </select>
    );
  }
);

// Keep intermediate decimal text ("1,", "1.") editable until focus leaves.
export const QuantityField = memo<{
  value: number;
  onCommit: (quantity: number) => void;
  className?: string;
  label: string;
}>(({ value, onCommit, className = '', label }) => {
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
    <input type="text" inputMode="decimal" aria-label={label}
      value={draft} onChange={event => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
      className={className}
    />
  );
});

// ---------- ItemsTable ----------
export const ItemsTable = memo<{ items: CalculatedItem[]; onRemove: (id: string) => void; onUpdate: (id: string, f: keyof BudgetItem, v: string | number) => void }>(
  ({ items, onRemove, onUpdate }) => (
    <div className="overflow-x-auto">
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
          {items.map(item => (
            <tr key={item.id} className="border-b border-slate-100 hover:bg-slate-50">
              <td className="p-3 font-mono text-xs">{item.code}</td>
              <td className="p-3">{item.description}</td>
              <td className="p-3 text-right">
                <QuantityField
                   value={item.quantity}
                   onCommit={next => onUpdate(item.id, 'quantity', next)}
                   label={`Quantidade de ${item.description || item.code}`}
                   className="w-20 px-2 py-1 border rounded text-right"
                 />
              </td>
              <td className="p-3 text-right">{formatCurrency(item.pvp)}</td>
              <td className="p-3 text-right font-semibold">{formatCurrency(item.totalPrice)}</td>
              <td className="p-3 text-center">
                <button onClick={() => onRemove(item.id)} className="text-red-500 hover:text-red-700">
                  <Trash2 size={16} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
);
