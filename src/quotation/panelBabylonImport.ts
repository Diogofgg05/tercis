import {Mesh as ThreeMesh,Vector3,Color} from 'three';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import {Color3} from '@babylonjs/core/Maths/math.color';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type {Scene,TransformNode} from '@babylonjs/core';
import {importCadModel} from './panelCadImport';
import type {CadModel} from './panelCadImport';
export type BabylonCadPart={positions:number[];indices:number[];color:[number,number,number]};
export type BabylonCadModel={name:string;format:CadModel['format'];sizeMm:[number,number,number];parts:BabylonCadPart[]};
export type BabylonCadModels=Record<string,BabylonCadModel>;
/** Preserve the imported geometry and its world transforms. GLB is in metres;
 * STEP import is in millimetres. Convert to centred millimetres and reflect Z
 * so the conventional glTF +Z face points toward the Babylon front camera. */
export function convertCadGeometry(model:CadModel):BabylonCadModel{
 const parts:BabylonCadPart[]=[],unit=model.format==='GLB'||model.format==='GLTF'?1000:1,point=new Vector3();let triangles=0;
 model.scene.updateMatrixWorld(true);
 model.scene.traverse(obj=>{
  if(!(obj instanceof ThreeMesh))return;
  const geometry=obj.geometry,position=geometry.getAttribute('position');
  if(!position)return;
  if('isInstancedMesh' in obj||'isSkinnedMesh' in obj||geometry.morphAttributes.position?.length)throw Error('Use geometria CAD estática, sem instâncias ou animação.');
  const index=geometry.getIndex(),count=index?.count??position.count;
  if(count%3!==0||position.count>1500000||(triangles+=count/3)>500000)throw Error('Limite de 500 000 triângulos por modelo.');
  const positions:number[]=[];
  for(let i=0;i<position.count;i++){point.fromBufferAttribute(position,i).applyMatrix4(obj.matrixWorld).multiplyScalar(unit);if(![point.x,point.y,point.z].every(Number.isFinite))throw Error('Geometria CAD inválida.');positions.push(point.x,point.y,-point.z);}
  const material=Array.isArray(obj.material)?obj.material:[obj.material];
  const groups=Array.isArray(obj.material)&&geometry.groups.length?geometry.groups:[{start:0,count,materialIndex:0}];
  for(const g of groups){const end=Math.min(count,g.start+g.count),indices:number[]=[];if(g.start<0||g.start%3||end%3)throw Error('Grupo de triângulos inválido.');
   for(let i=g.start;i+2<end;i+=3){const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2;if([a,b,c].some(n=>!Number.isInteger(n)||n<0||n>=position.count))throw Error('Índice CAD inválido.');indices.push(a,c,b);}
   const m=material[g.materialIndex??0],color=m&&'color' in m&&m.color instanceof Color?m.color:new Color('#a6b0b4');
   if(indices.length)parts.push({positions,indices,color:[color.r,color.g,color.b]});
  }
 });
 if(!parts.length||parts.length>300)throw Error('Modelo sem geometria utilizável ou demasiado complexo.');
 return {name:model.name,format:model.format,sizeMm:model.sizeMm,parts};
}
export async function importBabylonCad(file:File){const model=await importCadModel(file);try{return convertCadGeometry(model);}finally{model.scene.traverse(obj=>{if(obj instanceof ThreeMesh){obj.geometry.dispose();for(const m of Array.isArray(obj.material)?obj.material:[obj.material])m.dispose();}});}}
export function attachCadGeometry(model:BabylonCadModel,scene:Scene,parent:TransformNode,id:string,scale:number,x:number,y:number,z:number){
 for(const [i,p] of model.parts.entries()){
  const mesh=new Mesh(id+'-cad-'+i,scene),data=new VertexData(),normals:number[]=[];
  data.positions=p.positions;data.indices=p.indices;VertexData.ComputeNormals(p.positions,p.indices,normals);data.normals=normals;data.applyToMesh(mesh);
  const material=new PBRMaterial(id+'-cad-material-'+i,scene);material.albedoColor=new Color3(...p.color);material.metallic=.08;material.roughness=.55;
  mesh.material=material;mesh.parent=parent;mesh.position.set(x,y,z);mesh.scaling.setAll(scale);mesh.metadata={id,node:parent};mesh.isPickable=true;
 }
}
