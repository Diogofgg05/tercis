import type {CadTemplate} from './panelCadModel';

export const extraDevices=[
 ['fuse','Fusível cilíndrico',14,58,14,'plate','FU'],['fuse_holder','Porta-fusível DIN',18,78,65,'plate','FUSE'],
 ['transformer','Transformador',110,115,100,'plate','TRANSFORMER'],['isolator','Interruptor-seccionador',65,95,85,'plate','ISOLATOR'],
 ['busbar','Barramento de cobre',180,24,32,'plate','BUS'],['network_switch','Switch industrial',52,125,95,'plate','ETHERNET'],
 ['soft_starter','Soft starter',90,170,135,'plate','SOFT START'],['timer','Temporizador',22,90,70,'plate','TIMER'],
 ['communication','Módulo de comunicação',35,110,80,'plate','COMMS'],['io_module','Módulo de entradas e saídas',45,100,75,'plate','I/O'],
 ['emergency','Botão de emergência',45,45,65,'door',''],['selector','Seletor rotativo',30,30,60,'door',''],
 ['pilot_light','Sinalizador luminoso',30,30,40,'door',''],['siren','Sirene',70,90,55,'door',''],
 ['socket','Tomada de serviço',55,65,55,'plate','SERVICE'],['cable_gland','Prensa-cabos',32,50,32,'door',''],
 ['filter','Filtro de ventilação',120,120,28,'door',''],['heater','Resistência anticondensação',45,130,65,'plate','HEATER'],
 ['thermostat','Termóstato',35,65,60,'plate','THERMOSTAT'],
] as const;
export type ExtraCadKind=typeof extraDevices[number][0];
export const extraCadTemplates:CadTemplate[]=extraDevices.map(([kind,label,width,height,depth,surface])=>({key:'industrial-'+kind,kind,label,width,height,depth,surface,illustrative:true,fidelity:2}));
export const libraryFamilies=['Estruturas','Proteção','Comando','Automação','Porta e sinalização','Conectividade','Instalação','Ambiente'] as const;
export function templateFamily(template:CadTemplate):typeof libraryFamilies[number]{
 const kind=template.kind;if(kind==='rail'||kind==='duct')return 'Estruturas';if(['breaker','motor_breaker','fuse','fuse_holder','isolator'].includes(kind))return 'Proteção';if(['contactor','relay','safety_relay','timer','soft_starter'].includes(kind))return 'Comando';if(['plc','io_module','vfd','hmi'].includes(kind))return 'Automação';if(['button','emergency','selector','pilot_light','siren'].includes(kind))return 'Porta e sinalização';if(['network_switch','communication'].includes(kind))return 'Conectividade';if(['fan','filter','heater','thermostat'].includes(kind))return 'Ambiente';return 'Instalação';
}
