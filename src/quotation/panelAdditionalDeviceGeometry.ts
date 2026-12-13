import type {DevicePart,DeviceKind} from './panelDeviceGeometry';
type Builder={b:(name:string,x:number,y:number,z:number,w:number,h:number,d:number,color:string,shape?:DevicePart['shape'],metal?:number,roughness?:number,rotation?:number)=>DevicePart;shell:(color:string,w?:number,h?:number,d?:number,z?:number)=>unknown;terminals:(n:number,y:number,color?:string)=>void;din:()=>void;louvers:(count:number,y:number,w?:number,h?:number)=>void;screw:(x:number,y:number,z:number,r?:number)=>void};
export function additionalDeviceGeometry(kind:DeviceKind,width:number,height:number,{b,shell,terminals,din,screw}:Builder){
 const ivory='#d9ded6',dark='#253137',black='#0c161b',green='#27765f',steel='#aeb8bb';
 const disc=(name:string,x:number,y:number,z:number,diameter:number,depth:number,color:string,metal=0)=>b(name,x,y,z,diameter,diameter*width/height,depth,color,'cylinder',metal,.4);
 const dial=(y=0)=>{disc('Moldura do seletor',0,y,-.485,.66,.025,dark);disc('Escala graduada',0,y,-.50,.56,.012,'#e2e4d7');disc('Botão de ajuste',0,y,-.51,.35,.035,'#5e7776');b('Índice do seletor',0,y+.045,-.53,.022,.1,.006,black);};
 const rj=(x:number,y:number)=>{b('Carcaça Ethernet',x,y,-.455,.29,.16,.07,steel,'bevel',.75);b('Porta Ethernet',x,y,-.499,.23,.11,.008,black);for(let i=0;i<5;i++)b('Contacto RJ45',x-.09+i*.045,y+.015,-.505,.012,.06,.003,'#b49a54','box',.65);};
 if(kind==='fuse'){
  const body=b('Corpo cerâmico do fusível',0,0,0,.7,.76,.7,'#eee9d9','cylinder');body.axis='vertical';for(const sign of [-1,1]){const cap=b('Terminal metálico do fusível',0,sign*.40,0,.84,.18,.84,steel,'cylinder',.85,.25);cap.axis='vertical';}
 }else if(kind==='fuse_holder'){
  shell(ivory);b('Base de retenção',0,0,-.35,.86,.92,.28,dark,'bevel');b('Gaveta articulada',0,.01,-.43,.74,.77,.13,ivory,'bevel');b('Punho da gaveta',0,-.20,-.5,.6,.14,.025,'#6b7c7d','bevel');terminals(1,.40);terminals(1,-.40);din();
 }else if(kind==='transformer'){
  for(let i=0;i<13;i++)b('Laminação do núcleo',0,0,-.15+i*.045,.94,.88,.028,i%2?'#5e6b70':'#465257','bevel',.7,.58);
  b('Carrete isolante',0,0,-.35,.55,.72,.28,'#665748','bevel');for(const sign of [-1,1]){b('Bobina de cobre',sign*.20,0,-.43,.25,.58,.12,'#b67641','bevel',.65,.44);for(let i=0;i<9;i++)b('Espira da bobina',sign*.20,-.24+i*.06,-.495,.24,.012,.008,'#d39b61','box',.7);}
  terminals(4,-.40);for(const x of [-.38,.38])for(const y of [-.36,.36])screw(x,y,-.17,.055);
 }else if(kind==='isolator'){
  shell(dark);b('Máscara de seccionamento',0,0,-.40,.9,.70,.18,'#d7b935','bevel');terminals(3,.39);terminals(3,-.39);disc('Base do acionamento',0,0,-.50,.57,.02,black);disc('Seletor de corte',0,0,-.52,.40,.04,'#b33c33');b('Punho de corte',0,0,-.55,.14,.35,.035,'#c84c3f','bevel',0,.45,-.5);din();
 }else if(kind==='busbar'){
  b('Barra de cobre',0,0,-.31,.98,.46,.15,'#b57842','bevel',.85,.36);for(const x of [-.4,-.2,0,.2,.4]){disc('Ligação aparafusada',x,0,-.41,.045,.045,steel,.8);b('Apoio isolante',x,0,.20,.07,.87,.58,'#6e3f36','bevel');}
 }else if(kind==='network_switch'){
  shell('#38484c');for(const y of [.29,.08,-.13])for(const x of [-.20,.20])rj(x,y);terminals(3,-.40,green);for(let i=0;i<4;i++)disc('LED Ethernet',-.30+i*.2,.42,-.49,.045,.01,i%2?'#a2ac5d':'#49aa76');din();
 }else if(kind==='soft_starter'){
  shell('#b6c1bd');b('Módulo de potência',0,0,-.36,.88,.65,.26,dark,'bevel');terminals(3,.405);terminals(3,-.405);for(const x of [-.24,0,.24])disc('Ajuste de rampa',x,.13,-.50,.15,.025,'#8eaaaa');for(const y of [-.12,-.19]){b('Dissipação frontal',0,y,-.492,.7,.035,.01,black);}b('Indicador de bypass',0,-.25,-.50,.35,.026,.008,green);
 }else if(kind==='timer'||kind==='thermostat'){
  shell(ivory);b('Máscara de regulação',0,.02,-.40,.87,.7,.18,kind==='timer'?'#9aaeb0':'#b8c5b7','bevel');dial(kind==='timer'?.035:0);terminals(2,.405);terminals(2,-.405);din();
 }else if(kind==='communication'){
  shell('#758b91');rj(0,.22);rj(0,-.02);b('Interface de comunicação',0,-.27,-.49,.7,.16,.02,dark,'bevel');for(let i=0;i<4;i++)disc('LED de comunicação',-.3+i*.2,.43,-.5,.05,.01,i<2?'#53ac83':'#8c9b9b');din();
 }else if(kind==='io_module'){
  shell(dark);terminals(4,.405,green);terminals(4,-.405,green);b('Tampa dos canais',0,0,-.42,.8,.58,.15,ivory,'bevel');for(const x of [-.25,.25])for(let i=0;i<8;i++)disc('LED do canal',x,.22-i*.06,-.502,.04,.008,i%3===0?'#64b985':'#859c91');din();
 }else if(['emergency','selector','pilot_light'].includes(kind)){
  b('Bloco traseiro de contactos',0,0,.12,.58,.58,.74,dark,'bevel');disc('Rosca do comando',0,0,-.20,.62,.40,black);disc('Aro do comando',0,0,-.44,.85,.08,steel,.85);
  if(kind==='emergency'){disc('Anel de emergência',0,0,-.48,.99,.035,'#e7c232');b('Cabeça em cogumelo',0,0,-.51,.88,.88*width/height,.14,'#bc312f','sphere',0,.38);}
  else if(kind==='selector'){disc('Base do seletor',0,0,-.49,.70,.03,black);b('Chave seletora',0,0,-.52,.20,.62,.07,'#20343a','bevel',0,.34,-.6);}
  else{disc('Lente de sinalização',0,0,-.50,.70,.06,'#2cb78c');b('Cúpula da lente',0,0,-.52,.63,.63*width/height,.07,'#65c9a8','sphere',.05,.2);}
 }else if(kind==='siren'){
  b('Base da sirene',0,-.24,.15,.85,.42,.7,dark,'bevel');const housing=b('Corpo da sirene',0,.08,-.12,.84,.74,.74,'#b74a3b','cylinder');housing.axis='vertical';for(let i=0;i<6;i++)b('Ranhura acústica',0,-.14+i*.09,-.495,.61,.025,.02,black);b('Frente curva da sirene',0,.34,-.12,.84,.25,.74,'#c65c49','sphere');
 }else if(kind==='socket'){
  shell(ivory);disc('Rebaixo da tomada',0,0,-.43,.77,.13,dark);disc('Face da tomada',0,0,-.49,.61,.015,'#c7d1c5');for(const x of [-.16,.16])disc('Contacto da tomada',x,0,-.505,.09,.008,black);b('Contacto de proteção',0,.24,-.504,.09,.04,.007,steel,'box',.8);din();
 }else if(kind==='cable_gland'){
  const thread=b('Rosca do prensa-cabos',0,0,0,.62,.92,.62,'#6a7778','cylinder');thread.axis='vertical';const nut=b('Porca sextavada',0,-.13,0,.96,.20,.96,'#a4b0ae','cylinder',.55);nut.axis='vertical';nut.sides=6;const cap=b('Cabeça de vedação',0,.30,0,.82,.32,.82,'#879592','cylinder',.25);cap.axis='vertical';b('Vedante de borracha',0,.45,0,.54,.04,.54,black,'cylinder').axis='vertical';
 }else if(kind==='filter'){
  shell(ivory,.98,.98,.65,.15);b('Cartucho filtrante',0,0,-.40,.88,.88,.14,'#687d78','bevel');for(let i=0;i<13;i++)b('Lâmina do filtro',0,-.40+i*.066,-.49,.86,.035,.02,'#c8d0c8');for(const x of [-.43,.43])for(const y of [-.43,.43])screw(x,y,-.49,.055);
 }else if(kind==='heater'){
  b('Base do aquecedor',0,0,.22,.85,.94,.55,dark,'bevel');for(let i=0;i<8;i++)b('Aleta do aquecedor',-.40+i*.115,0,-.10,.055,.92,.77,'#394d51','bevel',.6,.64);terminals(2,-.40,green);din();
 }else return false;
 return true;
}
