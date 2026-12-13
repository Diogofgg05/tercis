import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import {CreateBox} from '@babylonjs/core/Meshes/Builders/boxBuilder';
import {CreateCylinder} from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import {CreateTorus} from '@babylonjs/core/Meshes/Builders/torusBuilder';
import {CreateSphere} from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import {CreatePlane} from '@babylonjs/core/Meshes/Builders/planeBuilder';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {Color3} from '@babylonjs/core/Maths/math.color';
import {Material} from '@babylonjs/core/Materials/material';
import type {Scene} from '@babylonjs/core/scene';
import type {CadEntity} from './panelCadModel';
import {deviceLabel,deviceParts} from './panelDeviceGeometry';
import type {HmiScreen} from './panelVisualExperience';
import type {DeviceKind} from './panelDeviceGeometry';

/** Small planar bevels catch the light without subdivision or a CSG dependency. */
function chamferedBox(scene:Scene,name:string,w:number,h:number,d:number){
 const mesh=new Mesh(name,scene),bevel=Math.min(w,h,d)*.055,positions:number[]=[],indices:number[]=[];
 const ring=(inset:number,z:number)=>{const x=w/2-inset,y=h/2-inset,c=Math.min(bevel*.65,x*.3,y*.3);return [[-x+c,-y,z],[x-c,-y,z],[x,-y+c,z],[x,y-c,z],[x-c,y,z],[-x+c,y,z],[-x,y-c,z],[-x,-y+c,z]];};
 const rings=[ring(bevel,-d/2),ring(0,-d/2+bevel),ring(0,d/2-bevel),ring(bevel,d/2)];
 for(const layer of rings)for(const vertex of layer)positions.push(...vertex);
 for(let layer=0;layer<3;layer++)for(let i=0;i<8;i++){const j=(i+1)%8,a=layer*8+i,b=(layer+1)*8+i,c=(layer+1)*8+j,d=layer*8+j;indices.push(a,b,c,a,c,d);}
 // Split cap vertices from the bevel: a moulded flat face must not inherit the
 // rounded edge normals, which otherwise create large triangular highlights.
 const normals:number[]=[],uvs:number[]=[];VertexData.ComputeNormals(positions,indices,normals);
 for(const [side,z] of [[0,-d/2],[3,d/2]]){const start=positions.length/3,nz=side===0?-1:1;for(const vertex of rings[side]){positions.push(...vertex);normals.push(0,0,nz);}const center=positions.length/3;positions.push(0,0,z);normals.push(0,0,nz);for(let i=0;i<8;i++){const a=start+i,b=start+(i+1)%8;indices.push(center,side===0?a:b,side===0?b:a);}}
 for(let i=0;i<positions.length;i+=3)uvs.push(positions[i]/w+.5,positions[i+1]/h+.5);const data=new VertexData();data.positions=positions;data.indices=indices;data.normals=normals;data.uvs=uvs;data.applyToMesh(mesh);return mesh;
}

export function buildIndustrialDevice(scene:Scene,root:Mesh,entity:CadEntity,makeMaterial:(color:string,metal:number,roughness:number)=>Material,detail:'full'|'compact'='full'){
 const kind=entity.kind as DeviceKind,{width:w,height:h,depth:d}=entity;
 for(const piece of deviceParts(kind,w,h)){
  if(detail==='compact'&&['Fenda do parafuso','Contacto RJ45','Nervura lateral','Aleta do dissipador','Ranhura lateral','Anel do parafuso','Relevo da manete'].includes(piece.name))continue;
  const pw=piece.w*w,ph=piece.h*h,pd=piece.d*d;let mesh:Mesh;
  if(piece.shape==='sphere'){mesh=CreateSphere(piece.name,{diameter:1,segments:detail==='compact'?8:20},scene);mesh.scaling.set(pw,ph,pd);}
  else if(piece.shape==='bevel'&&detail==='full')mesh=chamferedBox(scene,piece.name,pw,ph,pd);
  else if(piece.shape==='box'||piece.shape==='bevel')mesh=CreateBox(piece.name,{width:pw,height:ph,depth:pd},scene);
  else if(piece.shape==='cylinder'){mesh=CreateCylinder(piece.name,{diameter:1,height:1,tessellation:piece.sides??(detail==='compact'?8:24)},scene);if(piece.axis==='vertical')mesh.scaling.set(pw,ph,pd);else if(piece.axis==='horizontal'){mesh.rotation.z=Math.PI/2;mesh.scaling.set(ph,pw,pd);}else{mesh.rotation.x=Math.PI/2;mesh.scaling.set(pw,pd,ph);}}
  else{mesh=CreateTorus(piece.name,{diameter:1,thickness:.03,tessellation:24},scene);mesh.rotation.x=Math.PI/2;mesh.scaling.set(pw,pd/.03,ph);}
  mesh.rotation.z+=piece.rotation??0;mesh.position.set(piece.x*w,piece.y*h,(piece.z-.5)*d);mesh.parent=root;mesh.material=makeMaterial(piece.color,piece.metal??0,piece.roughness??.56);
 }
 const label=deviceLabel(kind,w);
 if(!label.code||typeof document==='undefined')return;
 const lw=label.w*w,lh=label.h*h,key=`cad-label:${kind}:${Math.round(w)}:${Math.round(lw/lh*100)}:${entity.screen??'machine'}`;
 let mat=scene.getMaterialByName(key) as StandardMaterial|null;
 if(!mat){
  const tw=1024,th=Math.max(128,Math.min(1024,Math.round(tw*lh/lw))),texture=new DynamicTexture(key,{width:tw,height:th},scene,true,Texture.TRILINEAR_SAMPLINGMODE),context=texture.getContext() as CanvasRenderingContext2D;
  texture.wrapU=texture.wrapV=Texture.CLAMP_ADDRESSMODE;texture.anisotropicFilteringLevel=4;
  if(kind==='hmi')drawOperatorScreen(context,tw,th,entity.screen);
  else if(label.screen){context.fillStyle='#b8d5c6';context.fillRect(0,0,tw,th);text(context,label.code,tw*.09,th*.62,th*.62,tw*.84,'#173b32');text(context,label.caption,tw*.09,th*.9,th*.15,tw*.84,'#35594c');}
  else{context.fillStyle=kind==='safety_relay'?'#f6df82':'#edf0e8';context.fillRect(0,0,tw,th);context.fillStyle='#327a63';context.fillRect(0,0,tw*.014,th);text(context,'TERCIS',tw*.075,th*.19,th*.13,tw*.85,'#5d726a');text(context,label.code,tw*.075,th*.61,th*.36,tw*.85,'#243731');context.fillStyle='#b8c5bc';context.fillRect(tw*.075,th*.70,tw*.85,Math.max(1,th*.01));text(context,label.caption,tw*.075,th*.91,th*.13,tw*.85,'#52665e');}
  texture.update(true);mat=new StandardMaterial(key,scene);mat.diffuseTexture=texture;mat.emissiveTexture=texture;mat.disableLighting=true;mat.diffuseColor=Color3.Black();mat.emissiveColor=Color3.White();mat.specularColor=Color3.Black();
 }
 const face=CreatePlane('Identificação '+label.code,{width:lw,height:lh},scene);face.parent=root;face.position.set(label.x*w,label.y*h,-d-.12);face.material=mat;
 if(detail==='full')addDeviceMarkings(scene,root,kind,w,h,d);
}
function text(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,size:number,width:number,color:string){ctx.fillStyle=color;ctx.font=`600 ${Math.max(8,size)}px Arial`;const measured=ctx.measureText(value).width;if(measured>width)ctx.font=`600 ${Math.max(8,size*width/measured)}px Arial`;ctx.fillText(value,x,y);}
/** Printed legends share one antialiased decal; no mesh per character. */
function addDeviceMarkings(scene:Scene,root:Mesh,kind:DeviceKind,w:number,h:number,d:number){
 if(kind==='terminal'||kind==='other')return;
 const key=`cad-print:${kind}:${w}:${h}`;let mat=scene.getMaterialByName(key) as StandardMaterial|null;
 if(!mat){
  const tw=512,th=Math.min(2048,Math.max(256,Math.round(tw*h/w))),texture=new DynamicTexture(key,{width:tw,height:th},scene,true,Texture.TRILINEAR_SAMPLINGMODE),ctx=texture.getContext() as CanvasRenderingContext2D;
  texture.hasAlpha=true;texture.wrapU=texture.wrapV=Texture.CLAMP_ADDRESSMODE;texture.anisotropicFilteringLevel=4;ctx.clearRect(0,0,tw,th);
  const legend=(value:string,x:number,y:number,sizeMm=1.5,color='#384147')=>{ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;ctx.font=`600 ${Math.max(9,th*sizeMm/h)}px Arial`;ctx.fillText(value,(x+.5)*tw,(.5-y)*th);};
  const row=(values:string[],y:number,color='#384147')=>values.forEach((v,i)=>legend(v,-.44+(i+.5)*.88/values.length,y,Math.min(1.7,w/values.length*.16),color));
  if(kind==='breaker'){
   const poles=Math.max(1,Math.min(4,Math.round(w/18)));row(Array.from({length:poles},(_,i)=>String(i*2+1)),.29);row(Array.from({length:poles},(_,i)=>String(i*2+2)),-.29);
   for(let i=0;i<poles;i++){const x=-.49+(i+.5)*.98/poles;legend('I',x,.075,2.1,'#e5e9e5');legend('O',x,-.045,1.5,'#c6cfcb');}
  }else if(kind==='motor_breaker'){row(['1L1','3L2','5L3'],.285);row(['2T1','4T2','6T3'],-.285);legend('I',-.30,.05,2);legend('O',.30,.05,2);legend('TEST',.29,-.25,1.2);legend('ADJ',-.27,-.25,1.2);}
  else if(kind==='contactor'){row(['1L1','3L2','5L3'],.245,'#bec9c5');row(['2T1','4T2','6T3'],-.245,'#374740');legend('TERCIS',0,.19,1.45);}
  else if(kind==='safety_relay'){row(['01','02','03','04'],.28);row(['05','06','07','08'],-.28);legend('PWR',-.28,.225,1.2);}
  else if(kind==='relay'){row(['01','02'],.29);row(['03','04'],-.29);legend('TERCIS',0,-.21,1.2,'#e1e9e4');}
  else if(kind==='power_supply'){legend('TERCIS  /  DC',0,.43,1.8);row(['01','02','03','04'],-.30);legend('DC OK',-.30,-.215,1.2);legend('ADJ',.30,-.235,1.2);}
  else if(kind==='plc'){row(['01','02','03','04','05','06'],.315);row(['07','08','09','10','11','12'],-.315);['PWR','RUN','ERR'].forEach((v,i)=>legend(v,-.35+i*.105,.285,1.2,'#e1e9e4'));legend('LAN',.31,-.27,1.65,'#d4dfd9');}
  else if(kind==='vfd'){legend('TERCIS  /  DRIVE',0,.40,2.2,'#e1e9e4');['MODE','RUN','STOP'].forEach((v,i)=>legend(v,-.21+i*.21,.025,1.55,i===0?'#344247':'#ffffff'));row(['01','02','03'],-.31);legend('VARIABLE SPEED',0,-.36,1.8,'#c8d2cf');}
  else if(kind==='hmi'){legend('TERCIS',-.32,-.425,2.2,'#c1ceca');legend('OPERATOR INTERFACE',.20,-.425,1.45,'#a4b7b0');}
  texture.update(true);mat=new StandardMaterial(key,scene);mat.diffuseTexture=mat.emissiveTexture=texture;mat.disableLighting=true;mat.diffuseColor=Color3.Black();mat.emissiveColor=Color3.White();mat.useAlphaFromDiffuseTexture=true;mat.transparencyMode=Material.MATERIAL_ALPHABLEND;mat.backFaceCulling=true;mat.specularColor=Color3.Black();
 }
 const decal=CreatePlane('Marcação frontal',{width:w*.998,height:h*.998},scene);decal.parent=root;decal.position.z=-d-.16;decal.material=mat;
}
function drawOperatorScreen(ctx:CanvasRenderingContext2D,w:number,h:number,screen:HmiScreen='machine'){
 if(screen==='off'){const glass=ctx.createLinearGradient(0,0,w,h);glass.addColorStop(0,'#14202a');glass.addColorStop(.5,'#070d12');glass.addColorStop(1,'#111d25');ctx.fillStyle=glass;ctx.fillRect(0,0,w,h);return;}
 if(screen!=='machine'){drawDemonstrationScreen(ctx,w,h,screen);return;}
 const background=ctx.createLinearGradient(0,0,w,h);background.addColorStop(0,'#1c3038');background.addColorStop(1,'#111f28');ctx.fillStyle=background;ctx.fillRect(0,0,w,h);
 ctx.fillStyle='#263f48';ctx.fillRect(0,0,w,h*.14);text(ctx,'TERCIS',w*.045,h*.094,h*.06,w*.3,'#e2efe7');text(ctx,'DEMONSTRAÇÃO',w*.64,h*.088,h*.032,w*.3,'#9fb5bb');
 text(ctx,'Process overview',w*.045,h*.245,h*.065,w*.7,'#e7eeed');text(ctx,'LOCAL CONTROL  /  SYSTEM MONITOR',w*.045,h*.30,h*.028,w*.85,'#91a9b0');
 ctx.fillStyle='#20373f';ctx.fillRect(w*.045,h*.36,w*.57,h*.36);text(ctx,'TREND',w*.07,h*.41,h*.028,w*.2,'#8fa8ae');
 ctx.strokeStyle='#34505a';ctx.lineWidth=1;for(let i=0;i<4;i++){ctx.beginPath();ctx.moveTo(w*.07,h*(.46+i*.065));ctx.lineTo(w*.59,h*(.46+i*.065));ctx.stroke();}
 const points=[.64,.58,.61,.49,.52,.45,.47];ctx.beginPath();points.forEach((v,i)=>{const x=w*(.07+i*.085),y=h*v;if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});ctx.lineTo(w*.58,h*.68);ctx.lineTo(w*.07,h*.68);ctx.closePath();ctx.fillStyle='#77c6b01c';ctx.fill();ctx.strokeStyle='#83d0b8';ctx.lineWidth=2;ctx.beginPath();points.forEach((v,i)=>{const x=w*(.07+i*.085),y=h*v;if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});ctx.stroke();
 for(const [i,label] of ['DRIVE','PROCESS','ENERGY'].entries()){const y=h*(.36+i*.125);ctx.fillStyle='#20373f';ctx.fillRect(w*.65,y,w*.305,h*.11);text(ctx,label,w*.67,y+h*.035,h*.025,w*.25,'#9bb2b7');ctx.fillStyle='#354f58';ctx.fillRect(w*.67,y+h*.06,w*.26,h*.018);ctx.fillStyle=['#83d0b8','#c7b67a','#7fadc8'][i];ctx.fillRect(w*.67,y+h*.06,w*(.16+i*.035),h*.018);}
 ctx.fillStyle='#86cfb6';ctx.beginPath();ctx.arc(w*.06,h*.79,h*.008,0,Math.PI*2);ctx.fill();text(ctx,'SYSTEM OVERVIEW',w*.08,h*.80,h*.025,w*.7,'#8fa9ac');
 for(const [i,label] of ['OVERVIEW','DIAGNOSTICS','SETTINGS'].entries()){ctx.fillStyle=i===0?'#345e60':'#20373f';ctx.fillRect(w*(.045+i*.31),h*.855,w*.29,h*.10);text(ctx,label,w*(.065+i*.31),h*.917,h*.027,w*.245,i===0?'#dcefe5':'#92acb2');}
}
function drawDemonstrationScreen(ctx:CanvasRenderingContext2D,w:number,h:number,screen:HmiScreen){
 ctx.fillStyle='#102330';ctx.fillRect(0,0,w,h);ctx.fillStyle='#1b3b48';ctx.fillRect(0,0,w,h*.15);text(ctx,'TERCIS',w*.04,h*.10,h*.065,w*.3,'#ecf5f1');text(ctx,'DEMONSTRAÇÃO',w*.64,h*.095,h*.032,w*.32,'#a4c3c6');
 const titles:Partial<Record<HmiScreen,string>>={motors:'Monitorização de motores',temperature:'Temperatura',alarms:'Registo de alarmes',production:'Produção',indicators:'Indicadores industriais',process:'Processo industrial'};text(ctx,titles[screen]??'',w*.05,h*.27,h*.07,w*.9,'#e1edeb');
 if(screen==='motors')for(let i=0;i<3;i++){const x=w*(.19+i*.31),y=h*.57;ctx.fillStyle='#24434f';ctx.beginPath();ctx.arc(x,y,h*.16,0,Math.PI*2);ctx.fill();ctx.strokeStyle=['#7bceb2','#7bceb2','#d5b66d'][i];ctx.lineWidth=h*.015;ctx.stroke();text(ctx,'M0'+(i+1),x-h*.065,y+h*.018,h*.055,w*.2,'#deece8');text(ctx,'EXEMPLO',x-h*.07,h*.81,h*.025,w*.23,'#8daeb4');}
 if(screen==='temperature'){text(ctx,'24.0°',w*.09,h*.66,h*.27,w*.65,'#82cfb5');text(ctx,'CELSIUS · EXEMPLO',w*.10,h*.78,h*.035,w*.7,'#8daeb4');for(let i=0;i<12;i++){ctx.fillStyle=i<8?'#82cfb5':'#2d4d58';ctx.fillRect(w*.78,h*(.78-i*.037),w*.1,h*.023);}}
 if(screen==='alarms')for(const [i,label] of ['Aviso de demonstração','Evento de demonstração','Informação de processo'].entries()){const y=h*(.39+i*.16);ctx.fillStyle='#1b3847';ctx.fillRect(w*.05,y,w*.9,h*.12);ctx.fillStyle=['#d5a66b','#c67a72','#7bb1c4'][i];ctx.fillRect(w*.05,y,w*.012,h*.12);text(ctx,label,w*.10,y+h*.075,h*.038,w*.8,'#d7e7e5');}
 if(screen==='production'){for(let i=0;i<9;i++){const bh=h*(.14+(Math.sin(i*1.7)+1)*.12);ctx.fillStyle=i===8?'#8cd4b9':'#426d7b';ctx.fillRect(w*(.08+i*.1),h*.80-bh,w*.06,bh);}text(ctx,'VOLUME DE PRODUÇÃO · EXEMPLO',w*.08,h*.9,h*.028,w*.85,'#91afb6');}
 if(screen==='indicators')for(const [i,label]of ['Disponibilidade','Carga','Eficiência'].entries()){const y=h*(.38+i*.16);text(ctx,label,w*.07,y+h*.06,h*.04,w*.35,'#c7dfdb');ctx.fillStyle='#254958';ctx.fillRect(w*.45,y,w*.48,h*.08);ctx.fillStyle=['#86cbb0','#86b7cb','#d0b779'][i];ctx.fillRect(w*.45,y,w*[.36,.25,.4][i],h*.08);}
 if(screen==='process'){ctx.strokeStyle='#5e8791';ctx.lineWidth=h*.012;ctx.beginPath();ctx.moveTo(w*.16,h*.56);ctx.lineTo(w*.83,h*.56);ctx.stroke();for(const [i,label] of ['ENTRADA','PROCESSO','SAÍDA'].entries()){const x=w*(.08+i*.32);ctx.fillStyle='#224451';ctx.fillRect(x,h*.40,w*.23,h*.31);ctx.fillStyle='#74bda8';ctx.fillRect(x+w*.02,h*.57,w*.19,h*.12);text(ctx,label,x+w*.02,h*.79,h*.027,w*.24,'#bdd6d7');}}
 text(ctx,'Ecrã ilustrativo · sem dados operacionais',w*.05,h*.97,h*.023,w*.9,'#7798a2');
}
