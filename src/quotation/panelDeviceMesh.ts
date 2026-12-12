import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import {CreateBox} from '@babylonjs/core/Meshes/Builders/boxBuilder';
import {CreateCylinder} from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import {CreateTorus} from '@babylonjs/core/Meshes/Builders/torusBuilder';
import {CreatePlane} from '@babylonjs/core/Meshes/Builders/planeBuilder';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {Color3} from '@babylonjs/core/Maths/math.color';
import type {Material} from '@babylonjs/core/Materials/material';
import type {Scene} from '@babylonjs/core/scene';
import type {CadEntity} from './panelCadModel';
import {deviceLabel,deviceParts} from './panelDeviceGeometry';
import type {DeviceKind} from './panelDeviceGeometry';

/** Small planar bevels catch the light without subdivision or a CSG dependency. */
function chamferedBox(scene:Scene,name:string,w:number,h:number,d:number){
 const mesh=new Mesh(name,scene),bevel=Math.min(w,h,d)*.055,positions:number[]=[],indices:number[]=[];
 const ring=(inset:number,z:number)=>{const x=w/2-inset,y=h/2-inset,c=Math.min(bevel*.65,x*.3,y*.3);return [[-x+c,-y,z],[x-c,-y,z],[x,-y+c,z],[x,y-c,z],[x-c,y,z],[-x+c,y,z],[-x,y-c,z],[-x,-y+c,z]];};
 const rings=[ring(bevel,-d/2),ring(0,-d/2+bevel),ring(0,d/2-bevel),ring(bevel,d/2)];
 for(const layer of rings)for(const vertex of layer)positions.push(...vertex);
 for(let layer=0;layer<3;layer++)for(let i=0;i<8;i++){const j=(i+1)%8,a=layer*8+i,b=(layer+1)*8+i,c=(layer+1)*8+j,d=layer*8+j;indices.push(a,b,c,a,c,d);}
 for(const [side,z] of [[0,-d/2],[3,d/2]]){const center=positions.length/3;positions.push(0,0,z);for(let i=0;i<8;i++){const a=side*8+i,b=side*8+(i+1)%8;indices.push(center,side===0?a:b,side===0?b:a);}}
 const normals:number[]=[],uvs:number[]=[];VertexData.ComputeNormals(positions,indices,normals);for(let i=0;i<positions.length;i+=3)uvs.push(positions[i]/w+.5,positions[i+1]/h+.5);const data=new VertexData();data.positions=positions;data.indices=indices;data.normals=normals;data.uvs=uvs;data.applyToMesh(mesh);return mesh;
}

export function buildIndustrialDevice(scene:Scene,root:Mesh,entity:CadEntity,makeMaterial:(color:string,metal:number,roughness:number)=>Material,detail:'full'|'compact'='full'){
 const kind=entity.kind as DeviceKind,{width:w,height:h,depth:d}=entity;
 for(const piece of deviceParts(kind,w,h)){
  if(detail==='compact'&&['Fenda do parafuso','Contacto RJ45','Nervura lateral','Aleta do dissipador'].includes(piece.name))continue;
  const pw=piece.w*w,ph=piece.h*h,pd=piece.d*d;let mesh:Mesh;
  if(piece.shape==='bevel'&&detail==='full')mesh=chamferedBox(scene,piece.name,pw,ph,pd);
  else if(piece.shape==='box'||piece.shape==='bevel')mesh=CreateBox(piece.name,{width:pw,height:ph,depth:pd},scene);
  else if(piece.shape==='cylinder'){mesh=CreateCylinder(piece.name,{diameter:1,height:1,tessellation:detail==='compact'?8:12},scene);mesh.rotation.x=Math.PI/2;mesh.scaling.set(pw,pd,ph);}
  else{mesh=CreateTorus(piece.name,{diameter:1,thickness:.03,tessellation:24},scene);mesh.rotation.x=Math.PI/2;mesh.scaling.set(pw,pd/.03,ph);}
  mesh.rotation.z=piece.rotation??0;mesh.position.set(piece.x*w,piece.y*h,(piece.z-.5)*d);mesh.parent=root;mesh.material=makeMaterial(piece.color,piece.metal??0,piece.roughness??.56);
 }
 const label=deviceLabel(kind,w);
 if(!label.code||typeof document==='undefined')return;
 const lw=label.w*w,lh=label.h*h,key=`cad-label:${kind}:${Math.round(w)}:${Math.round(lw/lh*100)}`;
 let mat=scene.getMaterialByName(key) as StandardMaterial|null;
 if(!mat){
  const tw=512,th=Math.max(96,Math.min(512,Math.round(tw*lh/lw))),texture=new DynamicTexture(key,{width:tw,height:th},scene,true,Texture.TRILINEAR_SAMPLINGMODE),context=texture.getContext() as CanvasRenderingContext2D;
  texture.wrapU=texture.wrapV=Texture.CLAMP_ADDRESSMODE;texture.anisotropicFilteringLevel=4;
  if(kind==='hmi')drawOperatorScreen(context,tw,th);
  else if(label.screen){context.fillStyle='#b8d5c6';context.fillRect(0,0,tw,th);text(context,label.code,tw*.09,th*.62,th*.62,tw*.84,'#173b32');text(context,label.caption,tw*.09,th*.9,th*.15,tw*.84,'#35594c');}
  else{context.fillStyle=kind==='safety_relay'?'#f7e7a5':'#eaf0e9';context.fillRect(0,0,tw,th);context.fillStyle='#237e63';context.fillRect(0,0,tw*.025,th);text(context,label.code,tw*.08,th*.47,th*.42,tw*.85,'#263b3b');context.fillStyle='#bac9bf';context.fillRect(tw*.08,th*.59,tw*.84,Math.max(1,th*.015));text(context,label.caption,tw*.08,th*.87,th*.17,tw*.85,'#526861');}
  texture.update(true);mat=new StandardMaterial(key,scene);mat.diffuseTexture=texture;mat.emissiveTexture=texture;mat.disableLighting=true;mat.specularColor=Color3.Black();
 }
 const face=CreatePlane('Identificação '+label.code,{width:lw,height:lh},scene);face.parent=root;face.position.set(label.x*w,label.y*h,-d-.12);face.material=mat;
}
function text(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,size:number,width:number,color:string){ctx.fillStyle=color;ctx.font=`600 ${Math.max(8,size)}px Arial`;const measured=ctx.measureText(value).width;if(measured>width)ctx.font=`600 ${Math.max(8,size*width/measured)}px Arial`;ctx.fillText(value,x,y);}
function drawOperatorScreen(ctx:CanvasRenderingContext2D,w:number,h:number){
 ctx.fillStyle='#163a3c';ctx.fillRect(0,0,w,h);ctx.fillStyle='#225452';ctx.fillRect(0,0,w,h*.15);text(ctx,'TERCIS',w*.055,h*.105,h*.075,w*.3,'#e2efe7');text(ctx,'OPERATOR',w*.055,h*.28,h*.085,w*.65,'#e2efe7');
 ctx.fillStyle='#8fd5ac';ctx.beginPath();ctx.arc(w*.9,h*.075,h*.016,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='#42706c';ctx.lineWidth=1;for(let i=0;i<4;i++){ctx.beginPath();ctx.moveTo(w*.055,h*(.4+i*.1));ctx.lineTo(w*.57,h*(.4+i*.1));ctx.stroke();}
 ctx.strokeStyle='#8fd5ac';ctx.lineWidth=3;ctx.beginPath();[.64,.57,.6,.44,.49,.39,.42].forEach((v,i)=>{const x=w*(.055+i*.085),y=h*v;if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});ctx.stroke();
 for(let i=0;i<3;i++){const y=h*(.38+i*.12);ctx.fillStyle='#2e5b57';ctx.fillRect(w*.66,y,w*.27,h*.07);ctx.fillStyle=['#7fbf9c','#c6bd83','#7ba8b5'][i];ctx.fillRect(w*.66,y,w*(.16+i*.035),h*.07);}
 for(const [i,label] of ['HOME','STATUS','SETUP'].entries()){ctx.fillStyle=i===0?'#377e68':'#244d4c';ctx.fillRect(w*(.05+i*.315),h*.84,w*.28,h*.12);text(ctx,label,w*(.075+i*.315),h*.923,h*.05,w*.23,'#d7e8df');}
}
