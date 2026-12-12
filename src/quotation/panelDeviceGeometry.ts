import type {PanelComponentType} from './panelVisual';

export type DeviceKind=PanelComponentType|'button'|'fan';
export type DevicePart={shape:'box'|'bevel'|'cylinder'|'torus';name:string;x:number;y:number;z:number;w:number;h:number;d:number;color:string;metal?:number;roughness?:number;rotation?:number};
// Original illustrative industrial geometry. Coordinates fit the declared envelope;
// +Y is up, -Z is the front. These shapes are not manufacturer specifications.
export function deviceParts(type:DeviceKind,widthMm=54,heightMm=100):DevicePart[]{
 const parts:DevicePart[]=[];
 const light='#e1e6e5',ivory='#cbd3d1',dark='#34434a',black='#172329',steel='#a7b5bc',green='#237e63',yellow='#e5c337';
 const b=(name:string,x:number,y:number,z:number,w:number,h:number,d:number,color:string,shape:DevicePart['shape']='box',metal=0,roughness=.56,rotation=0)=>parts.push({name,x,y,z,w,h,d,color,shape,metal,roughness,rotation});
 const shell=(color:string,w=.98,h=.98,d=.88,z=.05)=>b('Carcaça moldada',0,0,z,w,h,d,color,'bevel');
 const screw=(x:number,y:number,z:number,r=.09)=>{b('Cabeça do parafuso',x,y,z,r,r*widthMm/heightMm,.025,steel,'cylinder',.75,.3);b('Fenda do parafuso',x,y,z-.015,r*.62,.012,.008,black);};
 const terminals=(n:number,y:number,color=dark)=>{for(let i=0;i<n;i++){const pitch=.88/n,x=-.44+(i+.5)*pitch;b('Alojamento do terminal',x,y,-.35,pitch*.92,.17,.22,color,'bevel');b('Entrada do condutor',x,y+.035,-.468,pitch*.6,.06,.02,black);screw(x,y-.025,-.482,Math.min(5/widthMm,pitch*.53));}};
 const din=()=>{b('Pé de montagem DIN',0,-.24,.465,.7,.25,.06,dark,'bevel');b('Patilha de retenção',0,-.4,.455,.28,.13,.07,'#8e9b9e');};
 const louvers=(count:number,y:number,w=.78,h=.035)=>{for(let i=0;i<count;i++)b('Ranhura de ventilação',0,y-i*(h*1.7),-.483,w,h,.025,black);};
 if(type==='breaker'){
  const poles=Math.max(1,Math.min(4,Math.round(widthMm/18))),pitch=.98/poles;
  shell(ivory,.98,.98,.67,.155);b('Ombro frontal',0,0,-.285,.94,.55,.39,light,'bevel');
  for(let i=0;i<poles;i++){const x=-.49+(i+.5)*pitch;for(const sign of [-1,1]){b('Poço do terminal',x,sign*.385,-.29,pitch*.77,.145,.29,dark,'bevel');screw(x,sign*.385,-.45,Math.min(6/widthMm,pitch*.5));}b('Rebaixo da manete',x,.04,-.476,pitch*.8,.23,.025,black);b('Manete de comando',x,.075,-.478,pitch*.66,.105,.044,'#3b555a','bevel');b('Indicador mecânico',x,-.12,-.482,pitch*.42,.035,.02,green);if(i)b('Junta entre polos',-.49+i*pitch,0,-.487,.008,.52,.008,'#96a5a9');}
  din();
 }else if(type==='contactor'){
  shell(dark);b('Face da bobina',0,-.015,-.355,.82,.47,.25,light,'bevel');b('Janela de atuação',0,.015,-.49,.53,.12,.02,black);b('Contacto móvel',0,.015,-.495,.26,.055,.01,steel,'box',.55);
  terminals(3,.365);terminals(3,-.365);for(const s of [-1,1]){b('Contacto auxiliar lateral',s*.44,0,-.19,.1,.43,.4,'#59676a','bevel');b('Rebaixo lateral',s*.475,0,-.37,.025,.27,.12,black);}
  b('Tira de identificação',0,-.21,-.489,.65,.045,.02,green);din();
 }else if(type==='safety_relay'){
  shell(yellow);b('Painel frontal',0,0,-.42,.87,.58,.14,'#f3d96b','bevel');terminals(4,.385,green);terminals(4,-.385,green);
  b('Janela dos indicadores',-.29,.025,-.495,.15,.4,.01,dark);for(let i=0;i<4;i++)b('Indicador de estado',-.29,.17-i*.095,-.495,.055,.035,.01,i===3?'#d8a34c':'#80c69e','cylinder',0,.28);din();
 }else if(type==='relay'){
  shell(ivory,.95,.98,.69,.14);b('Tampa do relé',0,.025,-.29,.82,.63,.4,'#697c7e','bevel');b('Módulo da bobina',0,.03,-.43,.57,.34,.12,'#c3d0c8','bevel');b('Janela de estado',0,.205,-.495,.3,.04,.01,green);terminals(2,.405);terminals(2,-.405);din();
 }else if(type==='terminal'){
  shell(ivory,.98,.98,.74,.12);b('Corpo escalonado',0,0,-.24,.84,.83,.49,light,'bevel');
  for(const s of [-1,1]){b('Entrada do borne',0,s*.29,-.46,.65,.19,.06,dark,'bevel');screw(0,s*.29,-.49,.35);}
  b('Porta-etiqueta',0,0,-.485,.88,.17,.025,'#f4f4eb','bevel');b('Ponte de ligação',0,.13,-.485,.46,.045,.02,'#ce8c42');din();
 }else if(type==='power_supply'){
  shell(steel,.98,.98,.89,.035);b('Face metálica',0,.075,-.455,.89,.75,.07,'#c6cfd0','bevel',.55,.38);
  for(let row=0;row<6;row++)for(let col=0;col<5;col++)b('Perfuração da ventilação',-.32+col*.16,.34-row*.082,-.495,.085,.035,.01,dark);
  terminals(4,-.395,green);b('Indicador DC',-.31,-.19,-.495,.055,.025,.01,'#66c895','cylinder');b('Ajuste de tensão',.3,-.19,-.49,.085,.045,.02,'#487a92','cylinder');
  for(const s of [-1,1])for(let i=0;i<5;i++)b('Nervura lateral',s*.47,-.28+i*.14,-.04,.035,.035,.75,'#87979f','box',.6);din();
 }else if(type==='plc'){
  shell(dark);b('Módulo CPU',-.18,-.02,-.4,.56,.67,.18,'#61777c','bevel');b('Tampa de acesso',-.18,-.07,-.493,.49,.39,.01,'#abb9b8','bevel');b('Ranhura da tampa',-.18,-.2,-.499,.36,.012,.002,dark);
  terminals(6,.405,green);terminals(6,-.405,green);for(let i=0;i<5;i++)b('LED de diagnóstico',-.35+i*.105,.245,-.495,.035,.028,.01,i<3?'#6acb94':'#91a199','cylinder',0,.3);
  b('Porta de comunicação',.31,-.13,-.43,.22,.23,.12,steel,'bevel',.55);b('Cavidade RJ45',.31,-.13,-.495,.16,.15,.01,black);for(let i=0;i<6;i++)b('Contacto RJ45',.25+i*.024,-.085,-.499,.008,.065,.002,'#b7a56c','box',.5);
  for(let i=0;i<5;i++)b('Ventilação lateral',.385,.24-i*.08,-.475,.13,.025,.02,black);din();
 }else if(type==='vfd'){
  shell('#b9c3c6',.98,.98,.87,.05);b('Máscara frontal',0,.025,-.435,.85,.86,.12,dark,'bevel');b('Moldura do visor',0,.24,-.49,.68,.22,.018,black,'bevel');b('Vidro do visor',0,.24,-.499,.59,.15,.002,'#7ca49a','box',.05,.2);
  for(const [i,c] of ['#9caeb2',green,'#b8524a'].entries())b('Tecla do variador',-.21+i*.21,.025,-.485,.12,.055,.025,c,'cylinder',0,.4);
  louvers(4,-.13,.68,.026);terminals(3,-.405);for(const s of [-1,1])for(let i=0;i<7;i++)b('Aleta do dissipador',s*(.36+i*.018),0,.19,.012,.87,.55,steel,'box',.65,.32);
 }else if(type==='hmi'){
  shell(dark,.98,.98,.94,0);b('Aro do painel',0,0,-.465,.96,.96,.06,'#26383f','bevel');b('Rebaixo do vidro',0,.015,-.495,.88,.79,.01,black,'bevel');b('Vidro frontal',0,.02,-.499,.81,.7,.002,'#2d5554','box',.05,.2);
  for(const x of [-.43,.43])for(const y of [-.42,.42])screw(x,y,.49,.035);
 }else if(type==='button'){
  b('Bloco de contactos',0,0,.1,.65,.65,.78,dark,'bevel');b('Rosca de fixação',0,0,-.22,.73,.73,.42,black,'cylinder');b('Aro cromado',0,0,-.455,.99,.99,.075,steel,'cylinder',.85,.22);b('Junta do aro',0,0,-.49,.82,.82,.02,black,'cylinder');b('Cabeça de pressão',0,0,-.48,.76,.76,.04,green,'cylinder',0,.32);b('Reflexo do aro',0,0,-.497,.91,.91,.005,'#d7e1df','torus',.85,.2);
 }else if(type==='fan'){
  shell(ivory,.98,.98,.94,0);b('Moldura da grelha',0,0,-.46,.94,.94,.07,light,'bevel');b('Abertura circular',0,0,-.488,.82,.82,.02,dark,'cylinder');b('Anel de proteção',0,0,-.497,.77,.77,.005,'#8d9f9e','torus',.4);
  for(let i=0;i<9;i++)b('Lâmina da grelha',0,-.31+i*.078,-.497,Math.sqrt(Math.max(0,.39**2-(-.31+i*.078)**2))*2,.025,.005,ivory);
  for(const x of [-.4,.4])for(const y of [-.4,.4])screw(x,y,-.49,.055);
 }else{shell(ivory);b('Face do equipamento',0,0,-.43,.84,.62,.13,light,'bevel');terminals(3,.38);terminals(3,-.38);din();}
 return parts;
}

export type DeviceLabel={code:string;caption:string;x:number;y:number;w:number;h:number;screen?:boolean};
export function deviceLabel(type:DeviceKind,widthMm:number):DeviceLabel{
 const labels:Record<DeviceKind,DeviceLabel>={
  breaker:{code:'MCB',caption:Math.max(1,Math.min(4,Math.round(widthMm/18)))+'P  ·  TERCIS',x:0,y:.18,w:.7,h:.085},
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
 return labels[type];
}
