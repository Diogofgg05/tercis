import type {ManufacturerReference} from './manufacturerCatalog';
import {browseCatalog} from './catalogBrowse';
let pending:Promise<ManufacturerReference[]>|undefined;
type SourceReference=Omit<ManufacturerReference,'specifications'>&{specifications:Record<string,string|undefined>};
/** Load source packs only after opening the library; failed downloads can retry. */
export function loadManufacturerReferences(){
 pending??=Promise.all([import('../../data/reference-details.json'),import('../../data/additional-components.json'),import('../../data/abb-expanded-components.json')]).then(packs=>browseCatalog(packs.flatMap<SourceReference>(p=>p.default).map(row=>({...row,specifications:Object.fromEntries(Object.entries(row.specifications).filter((entry):entry is [string,string]=>typeof entry[1]==='string'))})))).catch(error=>{pending=undefined;throw error;});
 return pending;
}
