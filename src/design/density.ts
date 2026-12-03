import {readPreference,writePreference} from '../lib/browserStorage';
export type Density='compact'|'comfortable'|'spacious';
export function readDensity():Density{
 const saved=readPreference('tercis:ui-density');
 return saved==='compact'||saved==='comfortable'||saved==='spacious'?saved:readPreference('tercis:compact-ui')==='false'?'comfortable':'compact';
}
export function applyDensity(density:Density,persist=false){
 document.documentElement.dataset.density=density;
 document.documentElement.classList.toggle('tercis-compact',density==='compact');
 if(persist){writePreference('tercis:ui-density',density);writePreference('tercis:compact-ui',String(density==='compact'));}
}
