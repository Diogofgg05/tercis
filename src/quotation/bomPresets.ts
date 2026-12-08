import type {BomMapping} from './bom';
export type BomPreset={schema:1;name:string;headers:string[];mapping:BomMapping;separator:string;decimal:','|'.'};
const fields=['reference','description','quantity','cost','unit'] as const;
export function bomPreset(name:string,headers:string[],mapping:BomMapping,separator:string,decimal:','|'.'):BomPreset{
 if(!name.trim()||name.trim().length>80||!Array.isArray(headers)||!headers.length||headers.length>80||headers.some(h=>typeof h!=='string'||h.length>240)||![';',',','\t'].includes(separator)||![',','.'].includes(decimal)||!mapping||Object.keys(mapping).length!==5||fields.some(k=>!Number.isInteger(mapping[k])||mapping[k]<-1||mapping[k]>=headers.length))throw Error('Mapeamento inválido. Confirme nome, cabeçalhos e colunas.');
 const used=fields.map(k=>mapping[k]).filter(n=>n>=0);
 if(mapping.reference<0||mapping.quantity<0||new Set(used).size!==used.length)throw Error('Referência e quantidade são obrigatórias; cada coluna só pode ter uma função.');
 return {schema:1,name:name.trim(),headers:[...headers],mapping:{...mapping},separator,decimal};
}
export function readBomPresets(raw:string|null):BomPreset[]{
 try{const values=JSON.parse(raw??'[]');if(!Array.isArray(values))return [];return values.slice(0,10).flatMap(value=>{try{if(value?.schema!==1)return [];return [bomPreset(value.name,value.headers,value.mapping,value.separator,value.decimal)];}catch{return [];}});}catch{return [];}
}
export function applyBomPreset(preset:BomPreset,headers:string[],separator:string,decimal:','|'.'){
 const valid=bomPreset(preset.name,preset.headers,preset.mapping,preset.separator,preset.decimal);
 if(separator!==valid.separator||decimal!==valid.decimal)throw Error('O modelo usa outro separador ou decimal. Volte à etapa de ficheiro e confirme essas opções.');
 if(headers.length!==valid.headers.length||headers.some((h,i)=>h.trim()!==valid.headers[i].trim()))throw Error('Os cabeçalhos ou a sua ordem mudaram. Mapeie as colunas antes de importar.');
 return {...valid.mapping};
}
