import {IconButton} from './IconButton';
import {motion,useReducedMotion} from 'framer-motion';
import {CheckCircle2,ExternalLink,Info,Pencil,Ruler} from 'lucide-react';
import type {CatalogItem} from '../types';
import {needsVariantReview} from '../lib/catalogQuality';
import {studioMotion} from '../design/motionTokens';
import {CatalogCost} from './CatalogCost';
import {ProductPhoto} from './ProductDetails';
import type {ProductDetailTab} from './ProductDetails';
import {Button} from './Button';

interface Props {
  item:CatalogItem;
  demo?:boolean;
  onDetails:(item:CatalogItem,tab?:ProductDetailTab)=>void;
  onEdit?:()=>void;
  onConfirmCost?:()=>void;
}

/** Fixed information slots; additional specifications open the detail panel. */
export function ProductCard({item,demo=false,onDetails,onEdit,onConfirmCost}:Props){
  const reduced=useReducedMotion();
  const specifications=Object.entries(item.specifications||{}).filter(([key,value])=>key.trim()&&String(value).trim());
  const highlights=specifications.filter(([key])=>!/^(fabricante|marca|refer[eê]ncia|c[oó]digo(?: interno)?|fornecedor|categoria)$/i.test(key.trim())).slice(0,2);
  const specificationCount=specifications.length;
  const document=item.source_url&&/^https:\/\//i.test(item.source_url)?item.source_url:null;
  return <motion.article layout="position" initial={reduced?false:{opacity:0,y:8}} animate={{opacity:1,y:0}}
    transition={reduced?{duration:0}:studioMotion} className="tc-card catalog-component-card product-card" data-category="product" data-size="medium">
    <button type="button" className="product-card-photo" onClick={()=>onDetails(item)} aria-label={`Ver informação de ${item.reference||item.code}`}>
      <ProductPhoto item={item} shared/>
    </button>
    <div className="product-card-identity">
      <span className="catalog-card-brand">{item.brand||'Sem marca'}</span>
      <h3 className="product-card-title"><button type="button" title={item.description} onClick={()=>onDetails(item)}>{item.description}</button></h3>
      <p className="product-card-reference" title={item.reference||item.code}>{item.reference||item.code}</p>
      <span className="catalog-card-category">{item.category||'Outros'}</span>
    </div>
    <div className="product-card-technical">
      {highlights.length>0?<dl className="catalog-technical-highlights">{highlights.map(([key,value])=><div key={key}><dt title={key}>{key}</dt><dd title={value}>{value}</dd></div>)}</dl>:<p className="product-card-no-specs">Características na ficha do fabricante.</p>}
      <button type="button" className="product-card-specs" onClick={()=>onDetails(item,'specs')}><Ruler size={14}/> {specificationCount>2?`Ver ${specificationCount} características`:'Ver características'}</button>
      {needsVariantReview(item)&&<p className="catalog-variant-warning"><Info size={14}/> Variante a confirmar na ficha</p>}
    </div>
    <div className="product-card-cost">
      <span className="product-card-cost-label">Custo de compra</span>
      <CatalogCost item={item} demo={demo}/>
      {onConfirmCost&&<button type="button" className="catalog-revalidate-button" onClick={onConfirmCost}><CheckCircle2 size={14}/> Confirmar custo atual</button>}
    </div>
    <footer className="catalog-component-footer product-card-actions">
      <Button onClick={()=>onDetails(item)}>Ver ficha</Button>
      <div>
        {document&&<a href={document} target="_blank" rel="noopener noreferrer" className="product-card-icon" aria-label={`Documentação de ${item.reference||item.code}`} title="Documentação do fabricante"><ExternalLink size={16}/></a>}
        {onEdit&&<IconButton className="product-card-icon" label={`Editar artigo ${item.code}`} tooltip="Editar artigo e custo" onClick={onEdit}><Pencil size={16}/></IconButton>}
      </div>
    </footer>
  </motion.article>;
}
