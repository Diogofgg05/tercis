import type {EditorCatalogItem,EditorBudgetItem} from '../types';
const fold=(value:string|undefined)=>value?.trim().toLocaleUpperCase('pt-PT')??'';

/** An incomplete result set cannot establish a unique technical identity. */
export function completeCatalogCandidates(page:{items:EditorCatalogItem[];total:number}):EditorCatalogItem[]{
 if(!Number.isSafeInteger(page.total)||page.total<page.items.length||page.total>page.items.length)
  throw Error('A pesquisa da referência não devolveu todos os resultados. Confirme uma identificação mais específica no catálogo antes de continuar.');
 return page.items;
}
export function exactTechnicalMatches(item:Pick<EditorBudgetItem,'code'|'reference'|'brand'>,rows:EditorCatalogItem[]):EditorCatalogItem[]{
 const reference=fold(item.reference),code=fold(item.code),brand=fold(item.brand);
 return rows.filter(row=>(reference?fold(row.reference)===reference:Boolean(code)&&fold(row.code)===code)&&(!brand||fold(row.brand)===brand));
}

export type ExactCatalogPage={items:EditorCatalogItem[];total:number;snapshot:string;next:string|null};
/** Read the exact, tenant-authorized set, detecting edits between cursor pages. */
export async function collectExactCatalog(fetchPage:(after:string|null)=>Promise<ExactCatalogPage>):Promise<EditorCatalogItem[]>{
 const rows:EditorCatalogItem[]=[],seen=new Set<string>();let after:string|null=null,snapshot:string|undefined,total:number|undefined;
 for(let pages=0;pages<201;pages++){
  const page=await fetchPage(after);
  if(!Array.isArray(page.items)||!Number.isSafeInteger(page.total)||page.total<0||page.total>20000||typeof page.snapshot!=='string'||!page.snapshot||page.next!==null&&typeof page.next!=='string')throw Error('Resposta inválida na identificação exata do catálogo.');
  if(snapshot!==undefined&&(snapshot!==page.snapshot||total!==page.total))throw Error('O catálogo mudou durante a pesquisa. Repita para confirmar a referência.');
  snapshot=page.snapshot;total=page.total;
  for(const item of page.items){if(!item.id||seen.has(item.id))throw Error('A paginação do catálogo repetiu uma referência.');seen.add(item.id);rows.push(item);}
  if(page.next===null){if(rows.length!==total)throw Error('A identificação exata não devolveu todos os resultados.');return rows;}
  if(!page.items.length||page.next!==page.items[page.items.length-1]?.id||page.next===after)throw Error('A pesquisa do catálogo não avançou.');
  after=page.next;
 }
 throw Error('Demasiadas correspondências exatas. Confirme a identificação no catálogo.');
}
