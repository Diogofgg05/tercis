import {SegmentedControl} from './WorkspaceUI';
import { useEffect,useState } from 'react';
import {motion} from 'framer-motion';
import {studioSpring} from '../design/motionTokens';
import { BookOpen,ExternalLink,FileText,Package,Pencil,Ruler,ShieldCheck } from 'lucide-react';
import { WorkspaceDialog } from './WorkspaceDialog';
import {CatalogCost} from './CatalogCost';
import {needsVariantReview} from '../lib/catalogQuality';
import type { CatalogItem } from '../types';
import {manufacturerPhoto} from '../lib/manufacturerPhotos';

export function ProductPhoto({item,large=false,shared=false}:{item:CatalogItem;large?:boolean;shared?:boolean}){
 const photo=manufacturerPhoto(item);
 const [failed,setFailed]=useState(false);
 useEffect(()=>setFailed(false),[photo.url]);
 return <motion.div layoutId={shared?'catalog-photo:'+item.id:undefined} transition={studioSpring} className={(large?'product-photo product-photo-large':'product-photo')+(photo.family?' product-photo-family':'')}>
  {photo.url&&!failed?<img loading={large?'eager':'lazy'} decoding="async" width={photo.width} height={photo.height} src={photo.url} alt={photo.caption||item.description} onError={()=>setFailed(true)}/>:<div className="product-photo-fallback"><Package size={large?58:25}/>{large&&<span>{failed?'Não foi possível carregar a fotografia.':photo.caption||'Fotografia ainda não disponível'}</span>}</div>}
  {photo.family&&photo.url&&!failed&&<span className="product-photo-family-label">Imagem de família</span>}
 </motion.div>;
}

export type ProductDetailTab='overview'|'specs'|'documents';
export function ProductDetails({item,onClose,onEdit,demo=false,initialTab='overview'}:{item:CatalogItem|null;onClose:()=>void;onEdit?:(item:CatalogItem)=>void;demo?:boolean;initialTab?:ProductDetailTab}){
 const [tab,setTab]=useState<ProductDetailTab>(initialTab);
 useEffect(()=>setTab(initialTab),[item?.id,initialTab]);
 return <WorkspaceDialog open={Boolean(item)} onClose={onClose} title={item?.reference||'Informação do componente'} description={item?.brand?`${item.brand} · ${item.category}`:undefined} eyebrow="Ficha do catálogo" icon={<Package size={21}/>} size="xl" presentation="drawer" className="product-detail-drawer" footer={<><button type="button" className="tercis-button tercis-button-neutral" onClick={onClose}>Fechar ficha</button>{item&&onEdit&&<button type="button" className="tercis-button tercis-button-primary" onClick={()=>onEdit(item)}><Pencil size={16}/> Editar artigo e custo</button>}</>}>
  {item&&<div className="product-details"><figure className="product-visual"><ProductPhoto item={item} large shared/><figcaption>{manufacturerPhoto(item).caption||'Confirma a configuração na documentação do fabricante.'}</figcaption></figure>
   <section className="product-information"><h3>{item.description}</h3>{needsVariantReview(item)&&<p className="catalog-variant-warning"><ShieldCheck size={15}/> Configuração por confirmar. Valide a variante antes de encomendar.</p>}<div className="product-codes"><span>Código interno <strong>{item.code}</strong></span></div>
    <SegmentedControl className="product-detail-tabs" variant="underline" label="Informação do componente" value={tab} onChange={setTab} options={[{value:'overview',label:'Visão geral',icon:<Package size={15}/>},{value:'specs',label:'Características',icon:<Ruler size={15}/>},{value:'documents',label:'Documentos',icon:<FileText size={15}/>}]}/>
    {tab==='overview'&&<div className="product-detail-section"><div className="product-info-grid"><div><span>Unidade</span><strong>{item.unit||'un'}</strong></div><div><span>Aplicação</span><strong>{item.sector||'Não indicada'}</strong></div><div className="product-supplier"><span>Fornecedor de compra</span><strong>{item.supplier||'Por associar'}</strong></div></div><div className="product-cost-box"><span>Custo de compra</span><CatalogCost item={item} demo={demo}/><p>{item.price_pending?'Introduz o custo validado da tua empresa antes de usar este componente numa proposta.':'Valor interno da organização, sem margem comercial.'}</p></div></div>}
    {tab==='specs'&&<div className="product-detail-section">{Object.entries(item.specifications||{}).length?<dl className="product-specification-list">{Object.entries(item.specifications||{}).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{String(value)}</dd></div>)}</dl>:<p className="text-sm text-slate-500 leading-7">Consulta a ficha do fabricante para as características completas desta referência.</p>}<p className="product-spec-note"><ShieldCheck size={16}/> Confirma a compatibilidade e as condições de utilização na documentação oficial.</p></div>}
    {tab==='documents'&&<div className="product-detail-section">{item.source_url&&/^https:\/\//i.test(item.source_url)?<a className="product-document" href={item.source_url} target="_blank" rel="noopener noreferrer"><span><BookOpen size={24}/></span><div><strong>Documentação do fabricante</strong><small>Referência, características e informação técnica</small></div><ExternalLink size={17}/></a>:<p className="text-sm text-slate-500">Ainda não foi associada documentação a este artigo.</p>}</div>}
   </section>
  </div>}
 </WorkspaceDialog>;
}
