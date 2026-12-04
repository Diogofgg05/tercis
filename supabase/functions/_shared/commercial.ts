import {priceLine} from './decimal.ts';
export type CommercialSection={id:string;name:string;parent_id?:string;kind:'section'|'subquote';optional?:boolean;selected?:boolean};
export type CommercialConfig={schema:1;markup:number;discount:number;sections:CommercialSection[];assignments:Record<string,string>;optionals:Record<string,boolean>;alternatives:{id:string;name:string;choices:string[];selected:string}[]};
export const emptyCommercial=():CommercialConfig=>({schema:1,markup:0,discount:0,sections:[],assignments:{},optionals:{},alternatives:[]});
const uuid=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function validateCommercial(c:CommercialConfig,ids?:Set<string>):CommercialConfig{
 if(!c||typeof c!=='object'||Array.isArray(c)||c.schema!==1||Object.keys(c).some(k=>!['schema','markup','discount','sections','assignments','optionals','alternatives'].includes(k)))throw Error('Composição comercial inválida.');
 for(const [key,max] of [['markup',999999.9999],['discount',100]] as const)if(typeof c[key]!=='number'||!Number.isFinite(c[key])||c[key]<0||c[key]>max||priceLine(c[key],0,0,1).finalPrice!==c[key])throw Error('Percentagem global inválida.');
 if(!Array.isArray(c.sections)||c.sections.length>100||!Array.isArray(c.alternatives)||c.alternatives.length>50)throw Error('Demasiadas secções ou alternativas.');
 const sections=new Map<string,CommercialSection>();
 for(const s of c.sections){if(!s||Object.keys(s).some(k=>!['id','name','parent_id','kind','optional','selected'].includes(k))||!uuid.test(s.id)||sections.has(s.id)||typeof s.name!=='string'||!s.name.trim()||s.name.length>120||!['section','subquote'].includes(s.kind)||s.optional!==undefined&&typeof s.optional!=='boolean'||s.selected!==undefined&&typeof s.selected!=='boolean')throw Error('Secção comercial inválida.');sections.set(s.id,s);}
 for(const s of c.sections){let current:CommercialSection|undefined=s;const seen=new Set<string>();while(current){if(seen.has(current.id)||seen.size>=8)throw Error('Hierarquia de suborçamentos inválida.');seen.add(current.id);if(current.parent_id&&!sections.has(current.parent_id))throw Error('Secção principal inexistente.');current=current.parent_id?sections.get(current.parent_id):undefined;}}
 for(const [map,values] of [[c.assignments,'section'],[c.optionals,'boolean']] as const){if(!map||typeof map!=='object'||Array.isArray(map)||Object.keys(map).length>5000)throw Error('Atribuições comerciais inválidas.');for(const [id,value] of Object.entries(map))if(!uuid.test(id)||ids&&!ids.has(id)||values==='section'&&!sections.has(value as string)||values==='boolean'&&typeof value!=='boolean')throw Error('Artigo ou seleção comercial inválidos.');}
 const used=new Set<string>(),alternatives=new Set<string>();
 for(const a of c.alternatives){if(!a||Object.keys(a).some(k=>!['id','name','choices','selected'].includes(k))||!uuid.test(a.id)||alternatives.has(a.id)||typeof a.name!=='string'||!a.name.trim()||a.name.length>120||!Array.isArray(a.choices)||a.choices.length<2||a.choices.length>20||!a.choices.includes(a.selected))throw Error('Alternativa comercial inválida.');alternatives.add(a.id);for(const id of a.choices){if(!sections.has(id)||used.has(id))throw Error('Opção comercial duplicada.');used.add(id);}for(const id of a.choices){let parent=sections.get(id)?.parent_id;while(parent){if(a.choices.includes(parent))throw Error('Alternativas não podem conter os próprios descendentes.');parent=sections.get(parent)?.parent_id;}}}
 return c;
}
export function commercialLine(c:CommercialConfig,id:string){
 let included=c.optionals[id]!==false;const path:string[]=[];const nodes:{id:string;name:string;kind:string}[]=[];let section=c.sections.find(s=>s.id===c.assignments[id]);let kind='';
 while(section){path.unshift(section.name);nodes.unshift({id:section.id,name:section.name,kind:section.kind});if(section.optional){kind='optional';if(section.selected!==true)included=false;}if(c.alternatives.some(a=>a.choices.includes(section!.id))){kind='alternative';if(c.alternatives.some(a=>a.choices.includes(section!.id)&&a.selected!==section!.id))included=false;}section=section.parent_id?c.sections.find(s=>s.id===section!.parent_id):undefined;}
 if(Object.prototype.hasOwnProperty.call(c.optionals,id))kind='optional';
 return {commercial_included:included,commercial_section:path.join(' / '),commercial_path:nodes,commercial_kind:kind,global_markup:c.markup,global_discount:c.discount};
}
export function commercialPrice(item:{unit_cost?:number;unit_price?:number;margin?:number;discount?:number;quantity:number;global_markup?:number;global_discount?:number}){
 const original=priceLine(item.unit_cost??item.unit_price??0,item.margin??0,item.discount??0,item.quantity);
 if(!(item.global_markup??0)&&!(item.global_discount??0))return original;
 const adjusted=priceLine(original.finalPrice,item.global_markup??0,item.global_discount??0,item.quantity);
 return {...original,finalPrice:adjusted.finalPrice,subtotal:adjusted.subtotal};
}
export function projectCommercial<T extends {id?:string}>(items:T[],config?:CommercialConfig){if(!config)return items;validateCommercial(config,new Set(items.flatMap(i=>i.id?[i.id]:[])));return items.map(item=>({...item,...commercialLine(config,item.id??'')}));}
export function remapCommercial(c:CommercialConfig|undefined,ids:Map<string,string>){return c?{...c,assignments:Object.fromEntries(Object.entries(c.assignments).flatMap(([id,section])=>ids.has(id)?[[ids.get(id)!,section]]:[])),optionals:Object.fromEntries(Object.entries(c.optionals).flatMap(([id,selected])=>ids.has(id)?[[ids.get(id)!,selected]]:[]))}:undefined;}
export function pruneCommercial(c:CommercialConfig|undefined,items:{id?:string}[]){const ids=new Map(items.flatMap(i=>i.id?[[i.id,i.id]]:[]));return remapCommercial(c,ids);}
