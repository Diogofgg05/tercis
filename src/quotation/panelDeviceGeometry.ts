import type {CadKind} from './panelCadModel';
import {extraDevices} from './panelCadLibrary';
import {additionalDeviceGeometry} from './panelAdditionalDeviceGeometry';

export type DeviceKind=Exclude<CadKind,'rail'|'duct'>;
export type DevicePart={shape:'box'|'bevel'|'cylinder'|'torus'|'sphere';name:string;x:number;y:number;z:number;w:number;h:number;d:number;color:string;metal?:number;roughness?:number;rotation?:number;axis?:'front'|'vertical'|'horizontal';sides?:number};
// Original illustrative industrial geometry. Coordinates fit the declared envelope;
// +Y is up, -Z is the front. These shapes are not manufacturer specifications.
export function deviceParts(type:DeviceKind,widthMm=54,heightMm=100):DevicePart[]{
 const parts:DevicePart[]=[];
 const light='#e8e9e4',ivory='#d3d6cf',dark='#29343b',black='#10191f',steel='#aab4b8',green='#28755e',yellow='#e9bf29';
 const b=(name:string,x:number,y:number,z:number,w:number,h:number,d:number,color:string,shape:DevicePart['shape']='box',metal=0,roughness=.56,rotation=0)=>{const piece:DevicePart={name,x,y,z,w,h,d,color,shape,metal,roughness,rotation};parts.push(piece);return piece;};
 const shell=(color:string,w=.98,h=.98,d=.88,z=.05)=>b('Carcaça moldada',0,0,z,w,h,d,color,'bevel');
 const screw=(x:number,y:number,z:number,r=.09)=>{b('Anel do parafuso',x,y,z+.006,r*1.22,r*1.22*widthMm/heightMm,.022,black,'cylinder',.25,.4);b('Cabeça do parafuso',x,y,z,r,r*widthMm/heightMm,.025,steel,'cylinder',.8,.24);b('Fenda do parafuso',x,y,z-.015,r*.66,.008,.004,black);b('Fenda do parafuso',x,y,z-.015,.008,r*.66*widthMm/heightMm,.004,black);};
 const terminals=(n:number,y:number,color=dark)=>{for(let i=0;i<n;i++){const pitch=.88/n,x=-.44+(i+.5)*pitch;b('Alojamento do terminal',x,y,-.35,pitch*.92,.17,.22,color,'bevel');b('Entrada do condutor',x,y+.035,-.468,pitch*.6,.06,.02,black);screw(x,y-.025,-.482,Math.min(5/widthMm,pitch*.53));}};
 const sideVents=(count=6)=>{for(const sign of [-1,1])for(let i=0;i<count;i++)b('Ranhura lateral',sign*.493,.29-i*.1,.01,.006,.022,.46,black);};
 const din=()=>{b('Pé de montagem DIN',0,-.24,.465,.7,.25,.06,dark,'bevel');b('Patilha de retenção',0,-.4,.455,.28,.13,.07,'#8e9b9e');};
 const louvers=(count:number,y:number,w=.78,h=.035)=>{for(let i=0;i<count;i++)b('Ranhura de ventilação',0,y-i*(h*1.7),-.483,w,h,.025,black);};
 if(type==='breaker'){
  const poles=Math.max(1,Math.min(4,Math.round(widthMm/18))),pitch=.98/poles;
  shell(ivory,.98,.98,.67,.155);b('Ombro frontal',0,0,-.285,.94,.55,.39,light,'bevel');
  for(let i=0;i<poles;i++){const x=-.49+(i+.5)*pitch;for(const sign of [-1,1]){b('Poço do terminal',x,sign*.385,-.29,pitch*.77,.145,.29,dark,'bevel');screw(x,sign*.385,-.45,Math.min(6/widthMm,pitch*.5));}b('Rebaixo da manete',x,.04,-.476,pitch*.8,.23,.025,black);b('Manete de comando',x,.075,-.478,pitch*.66,.105,.044,'#293c43','bevel');for(let j=0;j<3;j++)b('Relevo da manete',x,.06+j*.02,-.499,pitch*.52,.005,.002,'#597078');b('Indicador mecânico',x,-.12,-.482,pitch*.42,.035,.02,green);if(i)b('Junta entre polos',-.49+i*pitch,0,-.487,.008,.52,.008,'#96a5a9');}
  if(poles>1){b('Ponte solidária das manetes',0,.075,-.503,.98-.98/poles*.2,.04,.018,'#273b41','bevel');}
  din();
 }else if(type==='motor_breaker'){
  shell(dark);b('Face do disjuntor térmico',0,0,-.39,.86,.63,.22,light,'bevel');
  terminals(3,.385);terminals(3,-.385);b('Rebaixo do seletor',0,.015,-.49,.62,.31,.015,black,'cylinder');b('Anel graduado',0,.015,-.495,.54,.27,.012,'#b7c3bb','cylinder');b('Seletor rotativo',0,.015,-.505,.42,.21,.03,'#263b41','cylinder');b('Punho do seletor',0,.015,-.514,.13,.24,.012,'#526765','bevel',0,.4,-.55);
  b('Botão de teste',.29,-.20,-.498,.1,.05,.012,'#c89b3c','cylinder');b('Ajuste térmico',-.27,-.20,-.498,.11,.055,.012,'#387ca0','cylinder');din();
 }else if(type==='contactor'){
  shell(dark);b('Face da bobina',0,-.015,-.355,.82,.47,.25,light,'bevel');b('Janela de atuação',0,.015,-.49,.53,.12,.02,black);b('Contacto móvel',0,.015,-.495,.26,.055,.01,steel,'box',.55);
  terminals(3,.365);terminals(3,-.365);for(const s of [-1,1]){b('Contacto auxiliar lateral',s*.44,0,-.19,.1,.43,.4,'#59676a','bevel');b('Rebaixo lateral',s*.475,0,-.37,.025,.27,.12,black);}
  b('Tira de identificação',0,-.21,-.489,.65,.025,.02,green);din();
 }else if(type==='safety_relay'){
  shell(yellow);b('Painel frontal',0,0,-.42,.87,.58,.14,'#f0ce52','bevel');terminals(4,.385,green);terminals(4,-.385,green);
  b('Janela dos indicadores',-.29,.025,-.495,.15,.4,.01,dark);for(let i=0;i<4;i++)b('Indicador de estado',-.29,.17-i*.095,-.495,.055,.035,.01,i===3?'#d8a34c':'#80c69e','cylinder',0,.28);din();
 }else if(type==='relay'){
  shell(ivory,.95,.98,.69,.14);b('Tampa do relé',0,.025,-.29,.82,.63,.4,'#697c7e','bevel');b('Módulo da bobina',0,.03,-.43,.57,.34,.12,'#c3d0c8','bevel');b('Janela de estado',0,.205,-.495,.3,.04,.01,green);terminals(2,.405);terminals(2,-.405);din();
 }else if(type==='terminal'){
  shell(ivory,.98,.98,.74,.12);b('Corpo escalonado',0,0,-.24,.84,.83,.49,light,'bevel');
  for(const s of [-1,1]){b('Entrada do borne',0,s*.29,-.46,.65,.19,.06,dark,'bevel');screw(0,s*.29,-.49,.35);}
  b('Porta-etiqueta',0,0,-.485,.88,.17,.025,'#f4f4eb','bevel');b('Ponte de ligação',0,.13,-.485,.46,.045,.02,'#ce8c42');din();
 }else if(type==='power_supply'){
  shell(steel,.98,.98,.89,.035);sideVents();b('Face metálica',0,.075,-.455,.89,.75,.07,'#c6cfd0','bevel',.55,.38);
  for(let row=0;row<7;row++)for(let col=0;col<6;col++)b('Perfuração da ventilação',-.33+col*.132,.32-row*.068,-.495,.055,.022,.006,dark);
  terminals(4,-.395,green);b('Indicador DC',-.31,-.19,-.495,.055,.025,.01,'#66c895','cylinder');b('Ajuste de tensão',.3,-.19,-.49,.085,.045,.02,'#487a92','cylinder');
  for(const s of [-1,1])for(let i=0;i<5;i++)b('Nervura lateral',s*.47,-.28+i*.14,-.04,.035,.035,.75,'#87979f','box',.6);din();
 }else if(type==='plc'){
  shell(dark);sideVents(5);b('Módulo CPU',-.18,-.02,-.4,.56,.67,.18,'#61777c','bevel');b('Tampa de acesso',-.18,-.07,-.493,.49,.39,.01,'#bfc9c3','bevel');b('Ranhura da tampa',-.18,-.2,-.499,.36,.012,.002,dark);
  terminals(6,.405,green);terminals(6,-.405,green);for(let i=0;i<5;i++)b('LED de diagnóstico',-.35+i*.105,.245,-.495,.035,.028,.01,i<3?'#6acb94':'#91a199','cylinder',0,.3);
  b('Porta de comunicação',.31,-.13,-.43,.22,.23,.12,steel,'bevel',.55);b('Cavidade RJ45',.31,-.13,-.495,.16,.15,.01,black);for(let i=0;i<6;i++)b('Contacto RJ45',.25+i*.024,-.085,-.499,.008,.065,.002,'#b7a56c','box',.5);
  for(let i=0;i<5;i++)b('Ventilação lateral',.385,.24-i*.08,-.475,.13,.025,.02,black);din();
 }else if(type==='vfd'){
  shell('#c6cbc8',.98,.98,.87,.05);sideVents(7);b('Máscara frontal',0,.025,-.435,.85,.86,.12,'#35424a','bevel');b('Moldura do visor',0,.24,-.49,.68,.22,.018,black,'bevel');b('Vidro do visor',0,.24,-.499,.59,.15,.002,'#7ca49a','box',.05,.2);
  for(const [i,c] of ['#9caeb2',green,'#b8524a'].entries())b('Tecla do variador',-.21+i*.21,.025,-.485,.12,.055,.025,c,'cylinder',0,.4);
  louvers(4,-.13,.68,.026);terminals(3,-.405);for(const s of [-1,1])for(let i=0;i<7;i++)b('Aleta do dissipador',s*(.36+i*.018),0,.19,.012,.87,.55,steel,'box',.65,.32);
 }else if(type==='hmi'){
  shell(dark,.98,.98,.94,0);b('Aro do painel',0,0,-.465,.96,.96,.06,'#26383f','bevel');b('Rebaixo do vidro',0,.015,-.495,.88,.79,.01,black,'bevel');b('Vidro frontal',0,.02,-.499,.81,.7,.002,'#2d5554','box',.05,.2);
  for(const x of [-.43,.43])for(const y of [-.42,.42])screw(x,y,.49,.035);
 }else if(type==='button'){
  b('Bloco de contactos',0,0,.1,.65,.65,.78,dark,'bevel');b('Rosca de fixação',0,0,-.22,.73,.73,.42,black,'cylinder');b('Aro cromado',0,0,-.455,.99,.99,.075,steel,'cylinder',.85,.22);b('Junta do aro',0,0,-.49,.82,.82,.02,black,'cylinder');b('Cabeça de pressão',0,0,-.48,.76,.76,.04,green,'cylinder',0,.32);b('Reflexo do aro',0,0,-.497,.91,.91,.005,'#d7e1df','torus',.85,.2);
 }else if(type==='fan'){
  shell(ivory,.98,.98,.94,0);b('Moldura da grelha',0,0,-.46,.94,.94,.07,light,'bevel');b('Abertura circular',0,0,-.465,.82,.82,.04,black,'cylinder');for(let i=0;i<5;i++){const angle=i*Math.PI*2/5;b('Pá do ventilador',Math.cos(angle)*.18,Math.sin(angle)*.18,-.487,.32,.12,.01,'#4d5e60','bevel',0,.55,angle+.6);}b('Cubo do ventilador',0,0,-.492,.21,.21,.012,'#8e9d99','cylinder',.3);b('Anel de proteção',0,0,-.497,.77,.77,.005,'#8d9f9e','torus',.4);
  for(let i=0;i<9;i++)b('Lâmina da grelha',0,-.31+i*.078,-.497,Math.sqrt(Math.max(0,.39**2-(-.31+i*.078)**2))*2,.025,.005,ivory);
  for(const x of [-.4,.4])for(const y of [-.4,.4])screw(x,y,-.49,.055);
 }else if(!additionalDeviceGeometry(type,widthMm,heightMm,{b,shell,screw,terminals,din,louvers})){shell(ivory);b('Face do equipamento',0,0,-.43,.84,.62,.13,light,'bevel');terminals(3,.38);terminals(3,-.38);din();}
 return parts;
}

export type DeviceLabel={code:string;caption:string;x:number;y:number;w:number;h:number;screen?:boolean};
export function deviceLabel(type:DeviceKind,widthMm:number):DeviceLabel{
 const labels:Partial<Record<DeviceKind,DeviceLabel>>={
  breaker:{code:'MCB',caption:Math.max(1,Math.min(4,Math.round(widthMm/18)))+'P  ·  TERCIS',x:0,y:.18,w:.7,h:.085},
  motor_breaker:{code:'MOTOR',caption:'THERMAL PROTECTION  /  3P',x:0,y:.23,w:.67,h:.085},
  contactor:{code:'KM',caption:'CONTACTOR',x:0,y:-.12,w:.62,h:.09},
  relay:{code:'KA',caption:'AUXILIARY RELAY',x:0,y:.03,w:.45,h:.18},
  safety_relay:{code:'SAFETY',caption:'STATUS  /  RESET',x:.1,y:-.03,w:.5,h:.24},
  terminal:{code:'X',caption:'TERMINAL',x:0,y:0,w:.72,h:.12},
  power_supply:{code:'DC POWER',caption:'POWER SUPPLY',x:0,y:-.27,w:.68,h:.075},
  plc:{code:'CPU',caption:'INDUSTRIAL CONTROL',x:-.18,y:-.05,w:.42,h:.19},
  vfd:{code:'0.00',caption:'DRIVE  ·  READY',x:0,y:.24,w:.56,h:.14,screen:true},
  hmi:{code:'OPERATOR',caption:'TERCIS',x:0,y:.02,w:.8,h:.69,screen:true},
  other:{code:'DEVICE',caption:'TERCIS',x:0,y:0,w:.6,h:.2},
  button:{code:'',caption:'',x:0,y:0,w:.1,h:.1},fan:{code:'',caption:'',x:0,y:0,w:.1,h:.1},
 };
 return labels[type]??{code:extraDevices.find(t=>t[0]===type)?.[6]??'DEVICE',caption:'TERCIS · MODELO ILUSTRATIVO',x:0,y:type==='network_switch'?-.29:type==='io_module'?0:.30,w:.68,h:.075};
}
