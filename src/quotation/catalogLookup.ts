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
