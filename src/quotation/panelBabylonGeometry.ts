import {Color3} from '@babylonjs/core/Maths/math.color';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import {deviceParts} from './panelDeviceGeometry';
import type {BabylonCadModel} from './panelBabylonImport';
import {CreateBox} from '@babylonjs/core/Meshes/Builders/boxBuilder';
import {CreateCylinder} from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import {CreateRibbon} from '@babylonjs/core/Meshes/Builders/ribbonBuilder';
import {CreateTorus} from '@babylonjs/core/Meshes/Builders/torusBuilder';
const MeshBuilder={CreateBox,CreateCylinder,CreateRibbon,CreateTorus};
import type {Scene} from '@babylonjs/core';
import type {CadDocument,CadEntity} from './panelCadModel';
import {footprint} from './panelCadModel';

export function material(scene:Scene,color:string,metal=0){const name=`cad:${color}:${metal}`,existing=scene.getMaterialByName(name);if(existing)return existing;const m=new PBRMaterial(name,scene);m.albedoColor=Color3.FromHexString(color);m.metallic=metal;m.roughness=metal?.36:.68;return m;}
function box(scene:Scene,parent:TransformNode,name:string,w:number,h:number,d:number,x:number,y:number,z:number,color:string,metal=0){const mesh=MeshBuilder.CreateBox(name,{width:w,height:h,depth:d},scene);mesh.position.set(x,y,z);mesh.material=material(scene,color,metal);mesh.parent=parent;return mesh;}
function screw(scene:Scene,parent:TransformNode,x:number,y:number,z:number,r=3){const mesh=MeshBuilder.CreateCylinder('Parafuso',{diameter:r*2,height:2,tessellation:8},scene);mesh.rotation.x=Math.PI/2;mesh.position.set(x,y,z);mesh.material=material(scene,'#89969c',.85);mesh.parent=parent;box(scene,parent,'Fenda',r*1.35,.8,.5,x,y,z-1.1,'#34414a');}
/** Sweep a closed, thin sheet cross-section along a straight axis. Units are mm. */
function profile(scene:Scene,parent:TransformNode,name:string,section:[number,number][],length:number,color:string,axis:'x'|'y'='x'){
 const path=(end:number)=>section.map(([a,z])=>axis==='x'?new Vector3(end,a,z):new Vector3(a,end,z));
 const mesh=MeshBuilder.CreateRibbon(name,{pathArray:[path(-length/2),path(length/2)],closePath:true,sideOrientation:Mesh.DOUBLESIDE},scene);mesh.parent=parent;mesh.material=material(scene,color,.8);return mesh;
}
export function cabinetGeometry(scene:Scene,doc:CadDocument){
 const root=new TransformNode('Armário paramétrico',scene),c=doc.cabinet,w=c.width,h=c.height,d=c.depth,t=1.5,color=c.material==='stainless'?'#b9c5cc':c.color;
 box(scene,root,'Fundo em chapa',w,h,t,0,0,24,color,.6);
 // Folded U profiles form the side panels and return flanges rather than five primitive slabs.
 const side:[number,number][]=[[-16,24],[0,24],[0,-d+40],[-16,-d+40],[-16,-d+42],[-t,-d+42],[-t,22],[-16,22]];
 for(const sign of [-1,1]){
  const wall=profile(scene,root,'Lateral dobrada',side.map(([x,z])=>[x*sign,z]),h,color,'y');wall.position.x=sign*w/2;
  const top=profile(scene,root,'Topo dobrado',side.map(([y,z])=>[y*sign,z]),w,color);top.position.y=sign*h/2;
 }
 if(c.plate){box(scene,root,'Chapa de montagem',w-40,h-40,2,0,0,3,'#b3bfc5',.8);for(const x of [-w/2+32,w/2-32])for(const y of [-h/2+32,h/2-32]){box(scene,root,'Suporte da chapa',14,14,16,x,y,13,'#7f9099',.8);screw(scene,root,x,y,0,4);}}
 for(const x of [-w/2+18,w/2-18])for(const y of [-h/2+18,h/2-18])screw(scene,root,x,y,-d+36);
 for(let i=0;i<3;i++){const hole=MeshBuilder.CreateTorus('Entrada de cabos',{diameter:25,thickness:2,tessellation:20},scene);hole.parent=root;hole.position.set(-40+i*40,-h/2-1,-d*.55);hole.material=material(scene,'#5d6c72',.6);}
 return root;
}
export function doorGeometry(scene:Scene,doc:CadDocument,angle:number,flat=false){
 const root=new TransformNode('Porta articulada',scene),c=doc.cabinet,w=c.width,h=c.height,color=c.material==='stainless'?'#b9c5cc':c.color;
 root.position.z=flat?0:-c.depth+35;
 const leaves=c.doors==='double'?2:1;
 for(let leaf=0;leaf<leaves;leaf++){
  const sign=leaves===2?(leaf===0?1:-1):c.hinge==='left'?1:-1,lw=w/leaves,cx=sign*lw/2,pivot=new TransformNode('Folha '+leaf,scene);pivot.parent=root;pivot.position.x=-sign*w/2;pivot.rotation.y=flat?0:sign*angle*Math.PI/180;
  box(scene,pivot,'Folha da porta',lw-4,h-4,2,cx,0,-2,color,.5);
  for(const s of [-1,1]){box(scene,pivot,'Rebordo da porta',lw-12,9,16,cx,s*(h/2-8),5,color,.6);box(scene,pivot,'Rebordo lateral',9,h-20,16,cx+s*(lw/2-8),0,5,color,.6);box(scene,pivot,'Vedante',lw-24,4,4,cx,s*(h/2-15),15,'#2d393d');}
  const handleX=cx+sign*(lw/2-45);box(scene,pivot,'Manípulo',14,85,16,handleX,0,-12,'#29383f');screw(scene,pivot,handleX,-25,-22,4);
  for(const y of [-h*.34,0,h*.34]){const hinge=MeshBuilder.CreateCylinder('Dobradiça',{diameter:12,height:42,tessellation:12},scene);hinge.parent=pivot;hinge.position.set(0,y,-1);hinge.material=material(scene,'#88979e',.85);}
 }
 return root;
}
const prototypes=new WeakMap<Scene,Map<string,Mesh>>();
export function entityGeometry(scene:Scene,e:CadEntity,doc:CadDocument):Mesh{
 let cache=prototypes.get(scene);if(!cache){cache=new Map();prototypes.set(scene,cache);}
 const key=JSON.stringify([e.kind,e.width,e.height,e.depth,e.profile,e.cover]);let template=cache.get(key);
 if(!template){template=buildEntity(scene,{...e,id:'prototype:'+key},doc);template.position.setAll(0);template.rotation.setAll(0);template.isPickable=false;const pieces=template.getChildMeshes().filter((mesh):mesh is Mesh=>mesh instanceof Mesh);const merged=Mesh.MergeMeshes(pieces,true,true,undefined,false,true);if(merged)merged.parent=template;for(const child of template.getChildMeshes()){child.isVisible=false;child.isPickable=false;child.freezeWorldMatrix();}cache.set(key,template);}
 const root=new Mesh(e.id,scene),f=footprint(e);root.position.set(e.x+f.width/2-doc.cabinet.width/2,doc.cabinet.height/2-e.y-f.height/2,0);root.rotation.z=e.rotation===90?-Math.PI/2:0;
 for(const source of template.getChildMeshes())if(source instanceof Mesh){const child=source.createInstance(source.name);child.parent=root;child.position.copyFrom(source.position);child.rotation.copyFrom(source.rotation);child.scaling.copyFrom(source.scaling);child.isVisible=true;child.isPickable=true;child.metadata={cadId:e.id};}
 root.metadata={cadId:e.id};return root;
}
function buildEntity(scene:Scene,e:CadEntity,doc:CadDocument):Mesh{
 const root=new Mesh(e.id,scene),w=e.width,h=e.height,d=e.depth,f=footprint(e);
 root.position.set(e.x+f.width/2-doc.cabinet.width/2,doc.cabinet.height/2-e.y-f.height/2,0);root.rotation.z=e.rotation===90?-Math.PI/2:0;
 if(e.kind==='rail'){
  const t=1,lip=17.5,base=12,dep=d;
  profile(scene,root,'Perfil '+(e.profile??'DIN'),[[-lip,0],[-lip,-t],[-base,-t],[-base,-dep+t],[base,-dep+t],[base,-t],[lip,-t],[lip,0],[base-t,0],[base-t,-dep+2*t],[-base+t,-dep+2*t],[-base+t,0]],w,'#b4c1ca');
  // Fastener slots are merged into one mesh; no per-slot draw call.
  for(const x of [-w/2+15,w/2-15])screw(scene,root,x,0,-d-1,2.5);
 }else if(e.kind==='duct'){
  box(scene,root,'Base da calha',w,h,2,0,0,-1,'#9aa7ad');
  const fingers:Mesh[]=[];for(const sign of [-1,1])for(let x=-w/2+3;x<w/2;x+=10)fingers.push(box(scene,root,'Ranhura',5,2,d,x,sign*(h/2-1),-d/2,'#9aa7ad'));
  if(fingers.length){const merged=Mesh.MergeMeshes(fingers,true,true,undefined,false,false);if(merged)merged.parent=root;}
  if(e.cover!==false)box(scene,root,'Tampa removível',w,h+2,2,0,0,-d,'#c7cfd2');
 }else if(e.kind==='terminal'){
  for(const [i,piece] of deviceParts('terminal').entries())if(piece.shape==='box')box(scene,root,'Borne '+i,piece.w*w,piece.h*h,piece.d*d,piece.x*w,piece.y*h,(piece.z-.5)*d,piece.color);else{const mesh=MeshBuilder.CreateCylinder('Ligação do borne',{diameter:piece.w*w,height:piece.d*d,tessellation:12},scene);mesh.rotation.x=Math.PI/2;mesh.position.set(piece.x*w,piece.y*h,(piece.z-.5)*d);mesh.parent=root;mesh.material=material(scene,piece.color,.4);}
 }else if(e.kind==='button'){
  const ring=MeshBuilder.CreateCylinder('Aro do botão',{diameter:w,height:5,tessellation:24},scene);ring.rotation.x=Math.PI/2;ring.parent=root;ring.position.z=-4;ring.material=material(scene,'#a8b7bd',.8);
  const cap=MeshBuilder.CreateCylinder('Botão',{diameter:w*.76,height:10,tessellation:24},scene);cap.parent=root;cap.rotation.x=Math.PI/2;cap.position.z=-10;cap.material=material(scene,'#15865e');
 }else{
  const yellow=e.kind==='safety_relay',dark=['contactor','vfd','plc','hmi'].includes(e.kind),color=yellow?'#efc940':dark?'#344750':'#d7dcde';
  box(scene,root,'Carcaça moldada',w,h,d*.82,0,0,-d*.41,color);
  box(scene,root,'Face',w*.9,h*.75,d*.12,0,0,-d*.88,color);
  if(e.kind==='hmi'||e.kind==='vfd'||e.kind==='plc'){
   box(scene,root,'Moldura do ecrã',w*.8,h*.4,3,0,h*.12,-d*.96,'#172a32');box(scene,root,'Ecrã',w*.69,h*.3,1,0,h*.12,-d*.98,'#71a394');
   for(let i=0;i<3;i++)box(scene,root,'Tecla',w*.12,h*.06,3,(i-1)*w*.22,-h*.19,-d*.98,i===2?'#278465':'#a3b2b8');
  }else if(e.kind==='breaker'){
   const poles=Math.max(1,Math.round(w/18));for(let i=0;i<poles;i++)box(scene,root,'Manete',w/poles*.6,h*.2,d*.15,-w/2+(i+.5)*w/poles,0,-d,'#253840');
  }else if(e.kind==='fan'){
   for(let y=-h*.4;y<h*.4;y+=8)box(scene,root,'Grelha',w*.85,3,3,0,y,-d,'#243940');
  }else{box(scene,root,'Etiqueta',w*.72,h*.2,1,0,0,-d*.96,yellow?'#f9e58b':'#e7ecec');for(let i=0;i<3;i++)box(scene,root,'LED',3,3,1,-w*.22+i*6,h*.19,-d*.97,'#34936a');}
  if(e.surface==='plate'){
   const n=Math.max(1,Math.min(6,Math.floor(w/11)));for(const sign of [-1,1])for(let i=0;i<n;i++){const x=-w/2+(i+.5)*w/n,y=sign*h*.4;box(scene,root,'Borne de raccordement',w/n*.8,h*.13,d*.12,x,y,-d*.9,'#35474e');screw(scene,root,x,y,-d*.98,Math.min(2.5,w/n*.2));}
   box(scene,root,'Encaixe de montagem',w*.75,35,3,0,0,1,'#586b73');
  }
  if(e.kind==='vfd'||e.kind==='power_supply'){const fins:Mesh[]=[];for(let i=0;i<8;i++)fins.push(box(scene,root,'Dissipador',w*.07,h*.85,8,-w*.42+i*w*.12,0,4,'#81949e',.7));const merged=Mesh.MergeMeshes(fins,true,true,undefined,false,false);if(merged)merged.parent=root;}
 }
 for(const mesh of root.getChildMeshes()){mesh.metadata={cadId:e.id};mesh.isPickable=true;}
 root.metadata={cadId:e.id};return root;
}
export const previewGeometry=(scene:Scene,e:CadEntity,doc:CadDocument)=>buildEntity(scene,e,doc);
/** Local, temporary CAD preview. Preserve uniform proportions; bounds are never official dimensions. */
export function importedEntityGeometry(scene:Scene,e:CadEntity,doc:CadDocument,model:BabylonCadModel){
 const root=new Mesh(e.id,scene),f=footprint(e),scale=Math.min(e.width/model.sizeMm[0],e.height/model.sizeMm[1],e.depth/model.sizeMm[2]);root.position.set(e.x+f.width/2-doc.cabinet.width/2,doc.cabinet.height/2-e.y-f.height/2,0);root.rotation.z=e.rotation===90?-Math.PI/2:0;
 for(const [i,part] of model.parts.entries()){const mesh=new Mesh(e.id+':cad:'+i,scene),data=new VertexData(),normals:number[]=[];data.positions=part.positions;data.indices=part.indices;VertexData.ComputeNormals(part.positions,part.indices,normals);data.normals=normals;data.applyToMesh(mesh);mesh.parent=root;mesh.scaling.setAll(scale);mesh.position.z=-e.depth/2;mesh.material=material(scene,new Color3(...part.color).toHexString());mesh.metadata={cadId:e.id};mesh.isPickable=true;}
 root.metadata={cadId:e.id};return root;
}
/** Reuse model geometry buffers for an illustrative preview without DOM images. */
export function ghostMaterial(scene:Scene,valid:boolean){const m=material(scene,valid?'#31a37d':'#d64c4c') as PBRMaterial;const name=m.name+':ghost';let ghost=scene.getMaterialByName(name);if(!ghost){ghost=m.clone(name);if(ghost){ghost.alpha=.38;ghost.transparencyMode=PBRMaterial.PBRMATERIAL_ALPHABLEND;}}return ghost??m;}
