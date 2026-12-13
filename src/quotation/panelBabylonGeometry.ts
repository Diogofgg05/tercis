import {attachDoorLogo} from './panelCadLogo';
import {Color3} from '@babylonjs/core/Maths/math.color';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {industrialMaterial} from './panelCadMaterials';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import {buildIndustrialDevice} from './panelDeviceMesh';
import type {BabylonCadModel} from './panelBabylonImport';
import {CreateBox} from '@babylonjs/core/Meshes/Builders/boxBuilder';
import {CreateCylinder} from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import {CreateRibbon} from '@babylonjs/core/Meshes/Builders/ribbonBuilder';
import {CreateTorus} from '@babylonjs/core/Meshes/Builders/torusBuilder';
const MeshBuilder={CreateBox,CreateCylinder,CreateRibbon,CreateTorus};
import type {Scene} from '@babylonjs/core';
import type {CadDocument,CadEntity} from './panelCadModel';
import {footprint} from './panelCadModel';

export const material=industrialMaterial;
function box(scene:Scene,parent:TransformNode,name:string,w:number,h:number,d:number,x:number,y:number,z:number,color:string,metal=0){const mesh=MeshBuilder.CreateBox(name,{width:w,height:h,depth:d},scene);mesh.position.set(x,y,z);mesh.material=material(scene,color,metal);mesh.parent=parent;return mesh;}
function screw(scene:Scene,parent:TransformNode,x:number,y:number,z:number,r=3){const mesh=MeshBuilder.CreateCylinder('Parafuso',{diameter:r*2,height:2,tessellation:8},scene);mesh.rotation.x=Math.PI/2;mesh.position.set(x,y,z);mesh.material=material(scene,'#89969c',.85);mesh.parent=parent;box(scene,parent,'Fenda',r*1.35,.8,.5,x,y,z-1.1,'#34414a');}
/** Sweep a closed, thin sheet cross-section along a straight axis. Units are mm. */
function profile(scene:Scene,parent:TransformNode,name:string,section:[number,number][],length:number,color:string,axis:'x'|'y'='x',metal=.8){
 const path=(end:number)=>section.map(([a,z])=>axis==='x'?new Vector3(end,a,z):new Vector3(a,end,z));
 const mesh=MeshBuilder.CreateRibbon(name,{pathArray:[path(-length/2),path(length/2)],closePath:true,sideOrientation:Mesh.DOUBLESIDE},scene);mesh.parent=parent;mesh.material=material(scene,color,metal);return mesh;
}
export function cabinetGeometry(scene:Scene,doc:CadDocument){
 const root=new TransformNode('Armário paramétrico',scene),c=doc.cabinet,w=c.width,h=c.height,d=c.depth,t=1.5,color=c.material==='stainless'?'#b9c5cc':c.color,finish=c.material==='stainless'?.85:.06;
 box(scene,root,'Fundo em chapa',w,h,t,0,0,24,color,finish);
 // Folded U profiles form the side panels and return flanges rather than five primitive slabs.
 const side:[number,number][]=[[-16,24],[0,24],[0,-d+40],[-16,-d+40],[-16,-d+42],[-t,-d+42],[-t,22],[-16,22]];
 for(const sign of [-1,1]){
  const wall=profile(scene,root,'Lateral dobrada',side.map(([x,z])=>[x*sign,z]),h,color,'y',finish);wall.position.x=sign*w/2;
  const top=profile(scene,root,'Topo dobrado',side.map(([y,z])=>[y*sign,z]),w,color,'x',finish);top.position.y=sign*h/2;
 }
 if(c.plate){box(scene,root,'Chapa de montagem',w-40,h-40,2,0,0,3,'#b3bfc5',.8).material=material(scene,'#aeb7b4',.8,.62);for(const x of [-w/2+32,w/2-32])for(const y of [-h/2+32,h/2-32]){box(scene,root,'Suporte da chapa',14,14,16,x,y,13,'#7f9099',.8);screw(scene,root,x,y,0,4);}}
 for(const x of [-w/2+18,w/2-18])for(const y of [-h/2+18,h/2-18])screw(scene,root,x,y,-d+36);
 for(let i=0;i<3;i++){const hole=MeshBuilder.CreateTorus('Entrada de cabos',{diameter:25,thickness:2,tessellation:20},scene);hole.parent=root;hole.position.set(-40+i*40,-h/2-1,-d*.55);hole.material=material(scene,'#5d6c72',.6);}
 for(const sign of [-1,1]){
  box(scene,root,'Montante interior',12,h-50,10,sign*(w/2-25),0,13,'#9aa6a9',.75);
  for(const y of [-h*.32,h*.32]){box(scene,root,'Suporte de fixação',28,38,5,sign*(w/2-15),y,29,'#7c898c',.8);screw(scene,root,sign*(w/2-15),y,24,3);}
 }
 if(c.installation==='floor'||c.plinth){
  const baseHeight=c.plinth?100:24;box(scene,root,'Rodapé',w-12,baseHeight,d-36,0,-h/2-baseHeight/2,-d/2+25,'#353e41',.25);
  box(scene,root,'Painel frontal do rodapé',w-24,baseHeight-8,3,0,-h/2-baseHeight/2,-d+40,color,finish);
  for(const x of [-w*.36,w*.36])box(scene,root,'Pé antivibração',36,8,36,x,-h/2-baseHeight-4,-d/2+25,'#171e20');
 }
 for(const sign of [-1,1])if(c.cablePlates==='both'||c.cablePlates===(sign===1?'top':'bottom')){
  box(scene,root,'Placa de passagem de cabos',w*.55,2,d*.48,0,sign*(h/2+1),-d*.5,'#8e9b9f',.75);
  for(let i=0;i<4;i++){const gland=MeshBuilder.CreateCylinder('Prensa-cabos',{diameter:18,height:12,tessellation:6},scene);gland.parent=root;gland.position.set(-45+i*30,sign*(h/2+8),-d*.5);gland.material=material(scene,'#596366',.3);}
 }
 for(const sign of [-1,1])if(c.ventilation==='both'||c.ventilation===(sign===1?'right':'left')){
  box(scene,root,'Abertura de ventilação',2,96,96,sign*(w/2+1),-h*.2,-d*.5,'#1b2529');
  for(let i=0;i<8;i++)box(scene,root,'Lâmina de ventilação',3,5,90,sign*(w/2+2),-h*.2-35+i*10,-d*.5,color,finish);
 }
 if(c.liftingEyes)for(const x of [-w*.32,w*.32]){box(scene,root,'Base do olhal',30,5,25,x,h/2+2,-d*.5,'#6d7e85',.8);const eye=MeshBuilder.CreateTorus('Olhal de elevação',{diameter:24,thickness:5,tessellation:24},scene);eye.parent=root;eye.rotation.x=Math.PI/2;eye.position.set(x,h/2+16,-d*.5);eye.material=material(scene,'#7c8b91',.85);}
 return root;
}
export function doorGeometry(scene:Scene,doc:CadDocument,angle:number,flat=false,logoUrl?:string){
 const root=new TransformNode('Porta articulada',scene),c=doc.cabinet,w=c.width,h=c.height,color=c.material==='stainless'?'#b9c5cc':c.color;
 root.position.z=flat?0:-c.depth+35;
 const leaves=c.doors==='double'?2:1;
 for(let leaf=0;leaf<leaves;leaf++){
  const sign=leaves===2?(leaf===0?1:-1):c.hinge==='left'?1:-1,lw=w/leaves,cx=sign*lw/2,pivot=new TransformNode('Folha '+leaf,scene);pivot.parent=root;pivot.position.x=-sign*w/2;pivot.rotation.y=flat?0:sign*angle*Math.PI/180;
  if(logoUrl&&leaf===0)attachDoorLogo(scene,pivot,logoUrl,cx,h*.34,Math.min(140,lw*.3));
  box(scene,pivot,'Folha da porta',lw-4,h-4,2,cx,0,-2,color,.5);
  for(const s of [-1,1]){box(scene,pivot,'Rebordo da porta',lw-12,9,16,cx,s*(h/2-8),5,color,.6);box(scene,pivot,'Rebordo lateral',9,h-20,16,cx+s*(lw/2-8),0,5,color,.6);box(scene,pivot,'Vedante',lw-24,4,4,cx,s*(h/2-15),15,'#2d393d');}
  const handleX=cx+sign*(lw/2-45);box(scene,pivot,'Manípulo',14,85,16,handleX,0,-12,'#29383f');screw(scene,pivot,handleX,-25,-22,4);
  box(scene,pivot,'Espelho da fechadura',23,100,2,handleX,0,-4,'#59686b',.65);box(scene,pivot,'Fenda da fechadura',1.8,8,1,handleX,31,-13,'#121b20');
  for(const y of [-h*.32,h*.32])box(scene,pivot,'Reforço interior da porta',lw-60,18,14,cx,y,9,color,.06);
  for(const y of [-h*.34,0,h*.34]){const hinge=MeshBuilder.CreateCylinder('Dobradiça',{diameter:12,height:42,tessellation:12},scene);hinge.parent=pivot;hinge.position.set(0,y,-1);hinge.material=material(scene,'#88979e',.85);}
 }
 return root;
}
const prototypes=new WeakMap<Scene,Map<string,Mesh>>();
export function entityGeometry(scene:Scene,e:CadEntity,doc:CadDocument,detail:'full'|'compact'='full'):Mesh{
 let cache=prototypes.get(scene);if(!cache){cache=new Map();prototypes.set(scene,cache);}
 const key=JSON.stringify([e.kind,e.width,e.height,e.depth,e.profile,e.cover,e.screen,detail]);let template=cache.get(key);
 if(!template){template=buildEntity(scene,{...e,id:'prototype:'+key},doc,detail);template.position.setAll(0);template.rotation.setAll(0);template.isPickable=false;const pieces=template.getChildMeshes().filter((mesh):mesh is Mesh=>mesh instanceof Mesh);const merged=Mesh.MergeMeshes(pieces,true,true,undefined,false,true);if(merged)merged.parent=template;for(const child of template.getChildMeshes()){child.isVisible=false;child.isPickable=false;child.freezeWorldMatrix();}cache.set(key,template);}
 const root=new Mesh(e.id,scene),f=footprint(e);root.position.set(e.x+f.width/2-doc.cabinet.width/2,doc.cabinet.height/2-e.y-f.height/2,0);root.rotation.z=e.rotation===90?-Math.PI/2:0;
 for(const source of template.getChildMeshes())if(source instanceof Mesh){const child=source.createInstance(source.name);child.parent=root;child.position.copyFrom(source.position);child.rotation.copyFrom(source.rotation);child.scaling.copyFrom(source.scaling);child.isVisible=true;child.isPickable=true;child.metadata={cadId:e.id};}
 root.metadata={cadId:e.id};return root;
}
function buildEntity(scene:Scene,e:CadEntity,doc:CadDocument,detail:'full'|'compact'='full'):Mesh{
 const root=new Mesh(e.id,scene),w=e.width,h=e.height,d=e.depth,f=footprint(e);
 if(e.kind==='rail'){
  const t=1,lip=17.5,base=12,dep=d;
  for(const sign of [-1,1])profile(scene,root,'Aba '+(e.profile??'DIN'),[[lip,0],[lip,-t],[base,-t],[base,-dep+t],[base-t,-dep+t],[base-t,0]].map(([y,z])=>[sign*y,z]),w,'#bac5cb');
  // The centre web is interrupted by real 18 × 6 mm mounting slots.
  const slots:number[]=[];for(let x=-w/2+40;x<w/2-25;x+=50)slots.push(x);let start=-w/2;
  for(const x of [...slots,w/2+9]){const end=Math.min(w/2,x-9);if(end>start)box(scene,root,'Alma perfurada',end-start,base*2,t,(start+end)/2,0,-dep+t/2,'#bac5cb',.8);if(x<w/2)for(const sign of [-1,1])box(scene,root,'Bordo do rasgo',18,base-3,t,x,sign*(base+3)/2,-dep+t/2,'#bac5cb',.8);start=x+9;}
  for(const x of [-w/2+15,w/2-15])screw(scene,root,x,0,-d-1,2.5);
 }else if(e.kind==='duct'){
  box(scene,root,'Base da calha',w,h,1.8,0,0,-.9,'#aeb5b6');
  const fingers:Mesh[]=[];for(const sign of [-1,1]){
   box(scene,root,'Espinha da parede',w,1.6,7,0,sign*(h/2-.8),-4.5,'#aeb5b6');
   for(let x=-w/2+3;x<w/2-1;x+=8){fingers.push(box(scene,root,'Dente ranhurado',5,1.6,d-9,x,sign*(h/2-.8),-(d+7)/2,'#aeb5b6'));fingers.push(box(scene,root,'Encaixe da tampa',5,3,2,x,sign*(h/2-1.5),-d+2,'#aeb5b6'));}
  }
  if(fingers.length){const merged=Mesh.MergeMeshes(fingers,true,true,undefined,false,false);if(merged)merged.parent=root;}
  if(e.cover!==false){const half=h/2+1;profile(scene,root,'Tampa com encaixe',[[-half,-d+4],[-half,-d-1],[half,-d-1],[half,-d+4],[half-1.2,-d+4],[half-1.2,-d+.4],[-half+1.2,-d+.4],[-half+1.2,-d+4]],w,'#d7dcda','x',0);}
 }else buildIndustrialDevice(scene,root,e,(color,metal,roughness)=>material(scene,color,metal,roughness),detail);
 // Internal merges must happen in local coordinates; otherwise the first
 // placement is baked into the prototype and applied again by every instance.
 root.position.set(e.x+f.width/2-doc.cabinet.width/2,doc.cabinet.height/2-e.y-f.height/2,0);root.rotation.z=e.rotation===90?-Math.PI/2:0;
 for(const mesh of root.getChildMeshes()){mesh.metadata={cadId:e.id};mesh.isPickable=true;}
 root.metadata={cadId:e.id};return root;
}
export const previewGeometry=(scene:Scene,e:CadEntity,doc:CadDocument)=>buildEntity(scene,e,doc);
/** Local, temporary CAD preview. Preserve uniform proportions; bounds are never official dimensions. */
export function importedEntityGeometry(scene:Scene,e:CadEntity,doc:CadDocument,model:BabylonCadModel){
 const root=new Mesh(e.id,scene),f=footprint(e),scale=Math.min(e.width/model.sizeMm[0],e.height/model.sizeMm[1],e.depth/model.sizeMm[2]);root.position.set(e.x+f.width/2-doc.cabinet.width/2,doc.cabinet.height/2-e.y-f.height/2,0);root.rotation.z=e.rotation===90?-Math.PI/2:0;
 for(const [i,part] of model.parts.entries()){const mesh=new Mesh(e.id+':cad:'+i,scene),data=new VertexData(),normals:number[]=[];data.positions=part.positions;data.indices=part.indices;VertexData.ComputeNormals(part.positions,part.indices,normals);data.normals=normals;data.applyToMesh(mesh);mesh.parent=root;mesh.scaling.setAll(scale);mesh.position.z=-e.depth/2;mesh.material=material(scene,new Color3(...part.color).toGammaSpace().toHexString());mesh.metadata={cadId:e.id};mesh.isPickable=true;}
 root.metadata={cadId:e.id};return root;
}
/** Reuse model geometry buffers for an illustrative preview without DOM images. */
export function ghostMaterial(scene:Scene,valid:boolean){const m=material(scene,valid?'#31a37d':'#d64c4c') as PBRMaterial;const name=m.name+':ghost';let ghost=scene.getMaterialByName(name);if(!ghost){ghost=m.clone(name);if(ghost){ghost.alpha=.38;ghost.transparencyMode=PBRMaterial.PBRMATERIAL_ALPHABLEND;}}return ghost??m;}
