import type {PanelComponentType} from './panelVisual';
export type DevicePart={shape:'box'|'cylinder';x:number;y:number;z:number;w:number;h:number;d:number;color:string};
// Coordinates are normalised to the equipment envelope. Negative Z is front.
// Original illustrative geometry: not a manufacturer's model or datasheet.
export function deviceParts(type:PanelComponentType):DevicePart[]{
 const parts:DevicePart[]=[];
 const b=(x:number,y:number,z:number,w:number,h:number,d:number,color:string,shape:DevicePart['shape']='box')=>parts.push({shape,x,y,z,w,h,d,color});
 const dark='#303D44',light='#DDE4E6',black='#172329',steel='#A6B4BA',green='#327B52',yellow='#E0B72D';
 const terminal=(x:number,y:number,w:number)=>{b(x,y,-.365,w,.13,.12,black);b(x,y,-.44,Math.min(w*.62,.12),.065,.07,steel,'cylinder');};
 if(type==='breaker'){
  b(0,0,.06,.97,.99,.86,light);b(0,0,-.39,.92,.49,.21,light);
  for(const x of [-.31,0,.31]){terminal(x,.375,.25);terminal(x,-.375,.25);b(x,.03,-.482,.24,.18,.036,dark);b(x,.03,-.478,.19,.09,.044,green);}
 }else if(type==='contactor'){
  b(0,0,.02,.98,.98,.94,dark);b(0,-.015,-.36,.91,.49,.24,light);b(0,.01,-.482,.69,.15,.035,black);
  for(const x of [-.31,0,.31]){terminal(x,.365,.25);terminal(x,-.365,.25);b(x,.01,-.49,.18,.10,.018,steel);}
  b(0,-.22,-.482,.72,.035,.025,green);
 }else if(type==='safety_relay'||type==='relay'){
  const safety=type==='safety_relay';b(0,0,.025,.97,.99,.93,safety?yellow:'#C8D1D4');b(0,0,-.449,.88,.57,.10,safety?'#F0D56A':light);
  for(const x of [-.33,-.11,.11,.33]){terminal(x,.37,.19);terminal(x,-.37,.19);}
  for(const y of [.15,.03,-.09]){b(-.28,y,-.499,.075,.05,.025,green,'cylinder');b(.05,y,-.499,.40,.022,.018,dark);}
  b(0,-.22,-.498,.72,.055,.02,light);
 }else if(type==='terminal'){
  b(0,0,.02,.96,.98,.94,light);b(0,0,-.36,.7,.91,.23,dark);
  for(const y of [-.29,.29]){b(0,y,-.482,.59,.22,.036,steel);b(0,y,-.49,.36,.15,.02,black,'cylinder');}
  b(0,0,-.485,.66,.17,.028,light);
 }else if(type==='hmi'){
  b(0,0,0,.99,.98,.96,dark);b(0,0,-.484,.86,.79,.026,'#71969B');b(0,.28,-.499,.80,.08,.008,'#355E65');
 }else if(type==='vfd'){
  b(0,0,.015,.96,.98,.94,dark);b(0,.12,-.414,.83,.43,.15,black);b(0,.21,-.495,.66,.14,.012,'#8DB1A5');
  for(const [i,c] of [steel,green,'#B94A40'].entries())b((i-1)*.19,.015,-.495,.12,.07,.012,c,'cylinder');
  for(let i=0;i<8;i++){b(-.39+i*.11,.40,-.47,.055,.11,.045,black);b(-.39+i*.11,-.26,-.47,.055,.14,.045,black);}
  for(const x of [-.31,0,.31])terminal(x,-.40,.23);
 }else if(type==='power_supply'){
  b(0,0,0,.98,.98,.96,steel);for(let y=0;y<8;y++)for(let x=0;x<5;x++)b(-.35+x*.175,.38-y*.085,-.485,.085,.043,.028,black,'cylinder');
  b(0,-.31,-.488,.82,.16,.022,'#C9AF49');for(const x of [-.3,-.1,.1,.3])terminal(x,-.40,.17);
 }else if(type==='plc'){
  b(0,0,0,.98,.98,.96,dark);for(const x of [-.36,-.18,0,.18,.36]){terminal(x,.38,.15);terminal(x,-.38,.15);}
  b(-.16,.045,-.485,.53,.42,.028,'#657F85');for(let i=0;i<6;i++)b(-.34+i*.13,.26,-.496,.07,.035,.015,green,'cylinder');
  b(.27,-.11,-.485,.22,.19,.028,black);b(.27,-.11,-.499,.15,.10,.012,steel);
 }else{b(0,0,0,.96,.98,.96,dark);b(0,0,-.48,.8,.56,.035,light);for(const x of [-.3,0,.3]){terminal(x,.37,.23);terminal(x,-.37,.23);}}
 return parts;
}
