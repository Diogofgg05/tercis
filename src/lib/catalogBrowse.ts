type Reference={code:string;brand?:string;price_updated_at?:string|null};
export function browseCatalog<T extends Reference>(items:T[],sort:'balanced'|'code'|'brand'|'recent'='balanced'):T[]{
 const byCode=(a:T,b:T)=>a.code.localeCompare(b.code,'pt-PT');
 const byBrand=(a:T,b:T)=>(a.brand||'').localeCompare(b.brand||'','pt-PT')||byCode(a,b);
 if(sort==='code')return [...items].sort(byCode);
 if(sort==='brand')return [...items].sort(byBrand);
 if(sort==='recent')return [...items].sort((a,b)=>(b.price_updated_at||'').localeCompare(a.price_updated_at||'')||byCode(a,b));
 const groups=new Map<string,T[]>();
 for(const item of [...items].sort(byBrand)){
  const key=(item.brand||'').toLowerCase();const group=groups.get(key)||[];group.push(item);groups.set(key,group);
 }
 const result:T[]=[];
 for(let index=0;result.length<items.length;index++)for(const group of groups.values())if(group[index])result.push(group[index]);
 return result;
}
