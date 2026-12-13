import type {PanelSpecification,QuoteStudio} from '../types';
import {validatePanelLayout,validRectangle,panelStates,zoneKinds} from './panelLayout';
import {validateCad} from './panelCadModel';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const panelGroupIds=(spec:PanelSpecification)=>[...new Set([...(spec.group_id?[spec.group_id]:[]),...(spec.group_ids??[])])];

export function validatePanelSpecs(studio:QuoteStudio,panelIds:Set<string>){
  const owned=new Set<string>(),groups=new Set(studio.groups.map(g=>g.id)),identifications=new Set<string>();
  for(const [id,spec] of Object.entries(studio.panel_specs)){
    if(!panelIds.has(id)||!spec||typeof spec!=='object'||Array.isArray(spec)||Object.keys(spec).some(k=>!['reference','type','quantity','width','height','depth','hours','group_id','group_ids','zones','item_zones','attachment_ids','identification','manufacturer','characteristics','observations','state','responsible_id','dimensions_verified','dimensions_source','layout','document_kinds','assembly','visual_request_id'].includes(k)))throw Error('Configuração de quadro inválida.');
    for(const key of ['identification','manufacturer','characteristics','observations'] as const)if(spec[key]!==undefined&&(typeof spec[key]!=='string'||spec[key]!.length>(['characteristics','observations'].includes(key)?2000:120)))throw Error('Identificação operacional inválida.');
    if(spec.visual_request_id!==undefined&&!uuid.test(spec.visual_request_id))throw Error('Pedido visual inválido.');
    const identity=spec.identification?.trim().toLocaleUpperCase('pt-PT');if(identity){if(identifications.has(identity))throw Error('A identificação do quadro deve ser única no orçamento.');identifications.add(identity);}
    if(spec.state!==undefined&&!Object.prototype.hasOwnProperty.call(panelStates,spec.state)||spec.responsible_id!==undefined&&!uuid.test(spec.responsible_id))throw Error('Estado ou responsável inválido.');
    for(const key of ['reference','type'] as const)if(spec[key]!==undefined&&(typeof spec[key]!=='string'||spec[key]!.length>120))throw Error('Referência ou tipo de quadro inválido.');
    for(const key of ['width','height','depth','hours'] as const)if(spec[key]!==undefined&&(!Number.isFinite(spec[key])||spec[key]!<0||spec[key]!>1000000))throw Error('Dimensão ou horas inválidas.');
    if(spec.quantity!==undefined&&(!Number.isInteger(spec.quantity)||spec.quantity<1||spec.quantity>1000))throw Error('A quantidade de quadros deve ser inteira, entre 1 e 1000.');
    if(spec.group_id!==undefined&&typeof spec.group_id!=='string'||spec.group_ids!==undefined&&(!Array.isArray(spec.group_ids)||spec.group_ids.length>100||new Set(spec.group_ids).size!==spec.group_ids.length))throw Error('Grupos de quadro inválidos.');
    const gids=panelGroupIds(spec);
    for(const gid of gids){if(!groups.has(gid)||owned.has(gid))throw Error('Cada grupo de materiais só pode contribuir para um quadro.');owned.add(gid);}
    const zones=new Set<string>();
    if(spec.zones!==undefined&&(!Array.isArray(spec.zones)||spec.zones.length>50))throw Error('Use até 50 zonas por quadro.');
    for(const zone of spec.zones??[]){if(!zone||Object.keys(zone).some(k=>!['id','name','kind','bounds'].includes(k))||typeof zone.id!=='string'||!uuid.test(zone.id)||zones.has(zone.id)||typeof zone.name!=='string'||!zone.name.trim()||zone.name.length>80||zone.kind!==undefined&&!Object.prototype.hasOwnProperty.call(zoneKinds,zone.kind)||zone.bounds!==undefined&&(!validRectangle(zone.bounds)||Object.keys(zone.bounds).some(k=>!['x','y','width','height'].includes(k))))throw Error('Zona de quadro inválida.');zones.add(zone.id);}
    if(spec.item_zones!==undefined&&(!spec.item_zones||typeof spec.item_zones!=='object'||Array.isArray(spec.item_zones)))throw Error('Atribuições de zonas inválidas.');
    for(const [line,zone] of Object.entries(spec.item_zones??{}))if(!gids.includes(studio.assignments[line])||!zones.has(zone))throw Error('A zona deve corresponder a um artigo deste quadro.');
    if(spec.attachment_ids!==undefined&&(!Array.isArray(spec.attachment_ids)||spec.attachment_ids.length>1000||new Set(spec.attachment_ids).size!==spec.attachment_ids.length||spec.attachment_ids.some(a=>typeof a!=='string'||!uuid.test(a))))throw Error('Anexos do quadro inválidos.');
    const lines=new Set(Object.keys(studio.assignments).filter(line=>gids.includes(studio.assignments[line])));
    validatePanelLayout(spec,lines);
    if(spec.assembly!==undefined){validateCad(spec.assembly,lines);for(const key of ['width','height','depth'] as const)if(spec[key]!==undefined&&spec[key]!==spec.assembly.cabinet[key])throw Error('As dimensões CAD e do quadro devem coincidir.');}
  }
}
