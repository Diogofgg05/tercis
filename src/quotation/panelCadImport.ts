import {Box3,BufferAttribute,BufferGeometry,Color,Group,LoadingManager,Mesh,MeshStandardMaterial,Vector3} from 'three';
import type {Object3D} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import type {BudgetItem} from '../types';

export type CadModel={name:string;format:'GLB'|'GLTF'|'STEP'|'STL'|'OBJ';scene:Object3D;sizeMm:[number,number,number]};
export type CadModels=Record<string,CadModel>;
export function modelKey(line:BudgetItem){const brand=line.brand?.trim().toLowerCase(),ref=line.reference?.trim().toLowerCase();return brand&&ref?JSON.stringify([brand,ref]):null;}
const maxBytes=20*1024*1024;
type StepMesh={color?:number[];attributes:{position:{array:number[]};normal?:{array:number[]}};index:{array:number[]}};
type StepResult={success:boolean;meshes:StepMesh[]};
const scripts=import.meta.glob('/node_modules/occt-import-js/dist/occt-import-js.js',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
const wasm=import.meta.glob('/node_modules/occt-import-js/dist/occt-import-js.wasm',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
async function stepScene(buffer:ArrayBuffer){
 const js=Object.values(scripts)[0],binary=Object.values(wasm)[0];
 if(!js||!binary)throw Error('Importador STEP não instalado. Utilize GLB ou instale occt-import-js@0.0.23 e reinicie o Vite.');
 // Classic dedicated worker: the CAD kernel is local, with a hard time limit.
 const source="self.onmessage=async e=>{try{importScripts(e.data.js);const occt=await self.occtimportjs({locateFile:()=>e.data.wasm});const r=occt.ReadStepFile(new Uint8Array(e.data.buffer),{linearUnit:'millimeter',linearDeflectionType:'bounding_box_ratio',linearDeflection:0.002,angularDeflection:0.3});if(!r.success||r.meshes.length>300||r.meshes.reduce((n,m)=>n+m.index.array.length,0)>1500000)throw Error('Modelo demasiado complexo ou inválido');self.postMessage(r);}catch(err){self.postMessage({error:String(err)})}}";
 const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
 let result:StepResult;
 try{result=await new Promise<StepResult>((resolve,reject)=>{const worker=new Worker(url);const done=()=>{clearTimeout(timer);worker.terminate();};const timer=setTimeout(()=>{done();reject(Error('Tempo limite da conversão STEP.'));},30000);worker.onmessage=e=>{done();if(e.data.error)reject(Error(e.data.error));else resolve(e.data as StepResult);};worker.onerror=()=>{done();reject(Error('Falha no motor STEP.'));};worker.postMessage({js:new URL(js,location.href).href,wasm:new URL(binary,location.href).href,buffer},[buffer]);});}finally{URL.revokeObjectURL(url);}
 const group=new Group();for(const m of result.meshes){const g=new BufferGeometry();g.setAttribute('position',new BufferAttribute(new Float32Array(m.attributes.position.array),3));if(m.attributes.normal)g.setAttribute('normal',new BufferAttribute(new Float32Array(m.attributes.normal.array),3));g.setIndex(new BufferAttribute(new Uint32Array(m.index.array),1));if(!m.attributes.normal)g.computeVertexNormals();group.add(new Mesh(g,new MeshStandardMaterial({color:m.color?new Color(m.color[0],m.color[1],m.color[2]):'#a6b0b4',roughness:.65})));}return group;
}
function checkGltfData(data:{buffers?:{uri?:string}[];images?:{uri?:string}[];accessors?:{count?:number}[];nodes?:unknown[];meshes?:unknown[]},binary:boolean){
 if([...(data.buffers??[]),...(data.images??[])].some(a=>a.uri!==undefined&&(binary||!/^data:(application\/(octet-stream|gltf-buffer)|image\/(png|jpeg));base64,/i.test(a.uri))))throw Error('Use um modelo autónomo, com recursos incorporados. Recursos externos estão bloqueados.');
 if((data.nodes?.length??0)>1000||(data.meshes?.length??0)>300||(data.accessors??[]).reduce((n,a)=>n+(a.count??0),0)>2000000)throw Error('Modelo demasiado complexo.');
}
function checkGlb(buffer:ArrayBuffer){const view=new DataView(buffer);if(buffer.byteLength<20||view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||view.getUint32(8,true)!==buffer.byteLength||view.getUint32(16,true)!==0x4e4f534a)throw Error('GLB inválido.');const size=view.getUint32(12,true);if(size>buffer.byteLength-20)throw Error('Cabeçalho GLB inválido.');checkGltfData(JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,size))),true);}
export async function importCadModel(file:File):Promise<CadModel>{
 if(file.size<=0||file.size>maxBytes)throw Error('Modelo CAD deve ter até 20 MB.');
 const isStep=/\.(step|stp)$/i.test(file.name),isGlb=/\.glb$/i.test(file.name),isGltf=/\.gltf$/i.test(file.name),isStl=/\.stl$/i.test(file.name),isObj=/\.obj$/i.test(file.name);if(!isStep&&!isGlb&&!isGltf&&!isStl&&!isObj)throw Error('Use STEP, STP, GLB, glTF autónomo, STL ou OBJ.');
 const buffer=await file.arrayBuffer();let scene:Object3D;
 if(isStep)scene=await stepScene(buffer);
 else if(isStl){const {STLLoader}=await import('three/examples/jsm/loaders/STLLoader.js');const geometry=new STLLoader().parse(buffer);scene=new Mesh(geometry,new MeshStandardMaterial({color:'#acb9b8',roughness:.55}));}
 else if(isObj){const {OBJLoader}=await import('three/examples/jsm/loaders/OBJLoader.js');scene=new OBJLoader().parse(new TextDecoder().decode(buffer));}
 else{if(isGlb)checkGlb(buffer);else checkGltfData(JSON.parse(new TextDecoder().decode(buffer)),false);const manager=new LoadingManager();manager.setURLModifier(url=>{if(url.startsWith('blob:')||url.startsWith('data:'))return url;throw Error('Recursos externos bloqueados.');});scene=(await new GLTFLoader(manager).parseAsync(isGltf?new TextDecoder().decode(buffer):buffer,'')).scene;}
 const bounds=new Box3().setFromObject(scene),size=bounds.getSize(new Vector3()),center=bounds.getCenter(new Vector3()),unit=isStep||isStl||isObj?1:1000;
 if(![size.x,size.y,size.z].every(n=>Number.isFinite(n)&&n>0&&n*unit<=1000000))throw Error('Dimensões do modelo inválidas.');
 const normalized=new Group();scene.position.sub(center);normalized.add(scene);
 return {name:file.name,format:isStep?'STEP':isStl?'STL':isObj?'OBJ':isGltf?'GLTF':'GLB',scene:normalized,sizeMm:[size.x*unit,size.y*unit,size.z*unit]};
}
