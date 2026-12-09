import type {PanelRenderKey} from './panelVisual';

// Original vector artwork. Normalised face coordinates are visual only;
// the CAD geometry remains the authoritative millimetre rectangle.
const rect=(x:number,y:number,w:number,h:number,fill:string,r=2,extra='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`;
const path=(d:string,fill:string,extra='')=>`<path d="${d}" fill="${fill}" ${extra}/>`;
const circle=(x:number,y:number,r:number,fill:string,extra='')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
const repeat=(n:number,fn:(i:number)=>string)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const screw=(x:number,y:number,r:number)=>circle(x,y,r,'#172126')+circle(x,y,r*.76,'url(#steel)')+path(`M${x-r*.5} ${y-r*.5}l${r} ${r}`,'none','stroke="#435056" stroke-width="1.4"');
const pins=(n:number,y:number)=>repeat(n,i=>{const x=8+i*84/n,w=84/n;return rect(x,y,w-2,15,'#11191d',2)+rect(x+1,y+1,w-4,2,'#67757b',.5)+screw(x+(w-2)/2,y+7.5,Math.min(5,w*.29));});
const label=(s:string,x:number,y:number,size=5,color='#ccd5d8')=>`<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" font-weight="600" fill="${color}" letter-spacing=".35">${s}</text>`;
const vent=(x:number,y:number,n:number,spacing:number,h:number)=>repeat(n,i=>rect(x+i*spacing,y,Math.max(1,spacing*.42),h,'#172126',.7)+rect(x+i*spacing+spacing*.43,y,0.7,h,'#7c898c',0));
const shell=(fill:string)=>rect(2,2,96,116,fill,5,'stroke="#435156" stroke-width=".8"')+path('M6 6H94V9H9V112H6Z','#ffffff','opacity=".32"')+path('M96 8V114H5V111H92V8Z','#111c20','opacity=".22"');
function face(key:PanelRenderKey):string{
 if(key.startsWith('vfd-')){
  const large=key==='vfd-large',small=key==='vfd-small';
  return shell('url(#dark)')+rect(7,7,86,106,'url(#black)',4)+vent(13,10,large?12:9,large?6.2:8.2,14)+rect(13,28,74,47,'url(#dark)',3)+rect(20,32,60,37,'#111a1e',3)+rect(24,36,52,15,'url(#screen)',2)+label('0.00',29,46,9,'#173b32')+repeat(3,i=>circle(33+i*17,58,5,['#a5b1b8','#32895b','#b34440'][i])+circle(33+i*17,56.5,2,'#ffffff','opacity=".2"'))+label(small?'COMPACT':large?'DRIVE L':'DRIVE M',12,82,5)+vent(13,85,large?12:9,large?6.2:8.2,14)+pins(5,102);
 }
 if(key==='contactor-default')return shell('url(#dark)')+rect(5,6,90,25,'url(#black)',3)+pins(3,10)+rect(8,31,84,59,'url(#white)',3)+rect(15,35,70,12,'#bec9ce',1)+label('CONTACTOR',18,43,6,'#354249')+rect(20,52,60,23,'#202d32',2)+repeat(3,i=>rect(23+i*19,55,16,17,'url(#dark)',1))+rect(34,78,32,8,'#718289',1)+rect(5,90,90,24,'url(#black)',3)+pins(3,96)+screw(12,85,3)+screw(88,85,3);
 if(key==='breaker-default')return shell('url(#white)')+pins(2,8)+rect(9,27,82,68,'url(#white)',3)+label('PROTECTION',15,36,5,'#46585d')+rect(19,43,62,38,'#a9b5b9',3)+rect(27,46,46,29,'url(#dark)',3)+rect(31,53,38,12,'url(#green)',2)+path('M32 55H68V58H32Z','#b9d1c4','opacity=".5"')+label('I / O',38,89,6,'#41535a')+pins(2,100);
 if(key==='safety-relay-default'||key==='relay-default'){
  const safety=key==='safety-relay-default';return shell(safety?'url(#yellow)':'url(#white)')+pins(4,8)+rect(9,26,82,69,safety?'#edd068':'#e2e8e9',2)+label(safety?'SAFETY':'RELAY',16,36,7,'#263238')+repeat(3,i=>circle(19,46+i*10,3,'#31453c')+circle(18.5,45.5+i*10,1.8,'#73bc80')+rect(28,44+i*10,45-i*5,3,'#68735a',.6))+rect(17,77,65,11,safety?'#f8e6a3':'#f1f5f5',1)+screw(88,90,3)+pins(4,99);
 }
 if(key==='terminal-default')return shell('url(#white)')+rect(13,4,74,112,'url(#dark)',3)+rect(21,8,58,40,'#8e9da4',3)+screw(50,27,12)+rect(21,72,58,40,'#8e9da4',3)+screw(50,92,12)+rect(17,52,66,16,'#e3e7e5',1)+label('X',43,63,9,'#354249');
 if(key==='power-supply-default')return shell('url(#steel)')+rect(9,8,82,79,'url(#steel)',2)+repeat(10,i=>repeat(8,j=>circle(15+j*10,14+i*6,2.1,'#253238')))+rect(10,78,80,17,'#d7e0e0',2)+label('24 V DC',16,87,7,'#354249')+circle(82,85,3,'#42935c')+rect(9,97,82,16,'#bba74e',1)+pins(4,98);
 if(key==='plc-default')return shell('url(#dark)')+pins(6,7)+rect(8,26,84,68,'url(#dark)',2)+rect(11,28,78,12,'#9babb0',1)+label('CONTROLLER',15,36,5,'#263238')+repeat(8,i=>circle(15+i*10,48,2.6,i%3?'#3da363':'#64736b'))+rect(13,57,38,28,'#19262d',2)+rect(17,61,30,18,'#627c80',1)+rect(57,57,29,28,'#172126',2)+repeat(2,i=>rect(61,62+i*10,21,6,'#a7b3b8',1))+pins(6,99);
 if(key==='hmi-default')return shell('url(#dark)')+rect(7,7,86,106,'#151e23',4)+rect(12,12,76,88,'url(#screen)',2)+rect(15,15,70,11,'#385e68',1)+label('CONTROL',20,23,6)+rect(18,34,29,22,'#d1e4e6',2)+rect(53,34,29,22,'#b6d3d5',2)+rect(18,62,64,29,'#7b9ba0',1)+path('M21 80L32 75 43 79 56 68 67 72 79 64','none','stroke="#e0f0ee" stroke-width="2"')+circle(50,107,2.3,'#58a877');
 return shell('url(#dark)')+pins(3,9)+rect(12,30,76,59,'url(#white)',2)+label('MODULE',25,43,7,'#36474d')+rect(22,51,56,22,'url(#dark)',2)+pins(3,99);
}
const defs='<defs><linearGradient id="dark" x2="1" y2="1"><stop stop-color="#65727a"/><stop offset=".18" stop-color="#424f56"/><stop offset=".72" stop-color="#303c43"/><stop offset="1" stop-color="#1b272d"/></linearGradient><linearGradient id="black" x2="1" y2="1"><stop stop-color="#303c42"/><stop offset="1" stop-color="#10191e"/></linearGradient><linearGradient id="white" x2="1" y2="1"><stop stop-color="#fafcfc"/><stop offset=".55" stop-color="#d9e0e2"/><stop offset="1" stop-color="#a9b6bd"/></linearGradient><linearGradient id="steel" x2="1" y2=".6"><stop stop-color="#e0e6e8"/><stop offset=".4" stop-color="#8f9da4"/><stop offset=".55" stop-color="#c5cfd3"/><stop offset="1" stop-color="#78878e"/></linearGradient><linearGradient id="yellow" x2="1" y2="1"><stop stop-color="#f8de67"/><stop offset=".55" stop-color="#d9b737"/><stop offset="1" stop-color="#a98a23"/></linearGradient><linearGradient id="green" x2="0" y2="1"><stop stop-color="#5a9a75"/><stop offset="1" stop-color="#245b40"/></linearGradient><linearGradient id="screen" x2="1" y2="1"><stop stop-color="#a8c9c4"/><stop offset="1" stop-color="#5c8b87"/></linearGradient></defs>';
export function deviceArtwork(key:PanelRenderKey):string{return '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="360" viewBox="0 0 100 120">'+defs+face(key)+'</svg>';}
const cache=new Map<PanelRenderKey,string>();
export function deviceArtworkUri(key:PanelRenderKey){const existing=cache.get(key);if(existing)return existing;const uri='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(deviceArtwork(key));cache.set(key,uri);return uri;}
