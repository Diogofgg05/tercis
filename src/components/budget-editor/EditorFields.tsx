import {Input} from '../Input';
import {PremiumSelect} from '../PremiumSelect';
import {memo,useEffect,useMemo,useState} from 'react';
import type {EditorCatalogItem as CatalogItem} from '../../types';
import {commitBudgetQuantity} from '../../lib/budgetNumbers';
export {StatusBadge} from '../StatusBadge';
import {formatCurrency} from '../../calc';
import {QuotationPhoto} from '../../quotation/QuotationPhoto';
const inputCls='tercis-input';

// ---------- ComponentSelect ----------
export const ComponentSelect = memo<{ options: CatalogItem[]; value: CatalogItem | null; loading?: boolean; unavailable?: boolean; onSearch?:(query:string)=>void;onChange: (v: CatalogItem | null) => void }>(
  ({ options, value, loading = false, unavailable = false, onChange,onSearch }) => {
    const available=useMemo(()=>value&&!options.some(o=>o.id===value.id)?[value,...options]:options,[options,value]);
    const grouped = useMemo(() => {
      const g = new Map<string, CatalogItem[]>();
      available.forEach(o => {
        const cat = o.category || 'Sem Categoria';
        const items = g.get(cat) ?? [];
        items.push(o);
        g.set(cat, items);
      });
      return g;
    }, [available]);

    return (
      <PremiumSelect
        id="quote-catalog-component"
        aria-label="Componente do catálogo"
        className={inputCls+' quote-component-select'}
        disabled={unavailable}
        aria-busy={loading}
        value={value?.id ?? ''}
        onChange={e => onChange(available.find(o => o.id === e.target.value) ?? null)}
        onSearch={onSearch} searchLoading={loading}
        optionKeywords={id=>{const o=available.find(i=>i.id===id);return [o?.reference,o?.brand,o?.category].join(' ');}}
        renderOption={id=>{const o=available.find(i=>i.id===id);return o?<span className="qs-rich-option"><QuotationPhoto item={o}/><span><strong>{o.description}</strong><small>{o.reference||o.code} · {o.brand||'Marca não indicada'} · {o.category||'Sem categoria'}</small><small>{o.price_pending?'Custo por confirmar':formatCurrency(o.unit_cost)}{o.price_updated_at?' · '+new Date(o.price_updated_at).toLocaleDateString('pt-PT'):''}{o.image_caption?' · '+o.image_caption:''}</small></span></span>:undefined;}}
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
    const next = commitBudgetQuantity(draft,value);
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
