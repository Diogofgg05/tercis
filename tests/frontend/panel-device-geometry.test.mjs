import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({stdin:{contents:"export * from './src/quotation/panelDeviceGeometry';export * from './src/quotation/panelDeviceMesh';export {NullEngine} from '@babylonjs/core/Engines/nullEngine';export {Scene} from '@babylonjs/core/scene';export {Mesh} from '@babylonjs/core/Meshes/mesh';export {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';",resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm',logLevel:'silent'});
const {deviceParts,buildIndustrialDevice,NullEngine,Scene,Mesh,PBRMaterial}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
test('disjuntor geometry uses the actual number of poles instead of repeating a 3-pole face',()=>{
 for(const poles of [1,2,3,4])assert.equal(deviceParts('breaker',18*poles).filter(p=>p.name==='Manete de comando').length,poles);
 for(const p of deviceParts('breaker',54,85).filter(p=>p.name==='Cabeça do parafuso'))assert.ok(Math.abs(p.w*54-p.h*85)<.0001,'Screw heads must stay circular in millimetres');
});
test('device cases have outward normals and all generated geometry stays finite',()=>{
 const engine=new NullEngine(),scene=new Scene(engine),root=new Mesh('test',scene),material=new PBRMaterial('test',scene);
 try{
  buildIndustrialDevice(scene,root,{kind:'contactor',width:45,height:85,depth:80},()=>material);
  for(const child of root.getChildMeshes()){
   const positions=child.getVerticesData('position'),normals=child.getVerticesData('normal');assert.ok(positions.length>0&&positions.every(Number.isFinite));assert.ok(normals.every(Number.isFinite));
   if(child.name==='Carcaça moldada')for(let i=0;i<positions.length;i+=3)assert.ok(positions[i]*normals[i]+positions[i+1]*normals[i+1]+positions[i+2]*normals[i+2]>0,'Case normals must face outwards');
  }
  assert.ok(Mesh.MergeMeshes(root.getChildMeshes(),false,true,undefined,false,true),'Detailed pieces must remain mergeable into an instanced prototype');
 }finally{scene.dispose();engine.dispose();}
});
