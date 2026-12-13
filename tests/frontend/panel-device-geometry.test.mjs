import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
const bundle=await build({stdin:{contents:"export * from './src/quotation/panelDeviceGeometry';export * from './src/quotation/panelDeviceMesh';export {previewGeometry} from './src/quotation/panelBabylonGeometry';export {initialCad,cadTemplates} from './src/quotation/panelCadModel';export {NullEngine} from '@babylonjs/core/Engines/nullEngine';export {Scene} from '@babylonjs/core/scene';export {Mesh} from '@babylonjs/core/Meshes/mesh';export {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';",resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm',logLevel:'silent'});
const {previewGeometry,initialCad,cadTemplates,deviceParts,buildIndustrialDevice,NullEngine,Scene,Mesh,PBRMaterial}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
test('disjuntor geometry uses the actual number of poles instead of repeating a 3-pole face',()=>{
 for(const poles of [1,2,3,4])assert.equal(deviceParts('breaker',18*poles).filter(p=>p.name==='Manete de comando').length,poles);
 for(const p of deviceParts('breaker',54,85).filter(p=>p.name==='Cabeça do parafuso'))assert.ok(Math.abs(p.w*54-p.h*85)<.0001,'Screw heads must stay circular in millimetres');
});
test('multiphase handles are mechanically linked and thermal motor protection has a separate selector',()=>{
 for(const poles of [2,3,4])assert.equal(deviceParts('breaker',18*poles,85).filter(p=>p.name==='Ponte solidária das manetes').length,1);
 const thermal=deviceParts('motor_breaker',45,90);assert.equal(thermal.filter(p=>p.name==='Seletor rotativo').length,1);assert.equal(thermal.filter(p=>p.name==='Cabeça do parafuso').length,6);assert.equal(thermal.filter(p=>p.name==='Manete de comando').length,0);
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
test('flat moulded faces keep constant normals separate from the edge bevel',()=>{
 const engine=new NullEngine(),scene=new Scene(engine),root=new Mesh('test',scene),material=new PBRMaterial('test',scene);
 try{
  buildIndustrialDevice(scene,root,{kind:'contactor',width:45,height:85,depth:80},()=>material);
  const shell=root.getChildMeshes().find(m=>m.name==='Carcaça moldada'),positions=shell.getVerticesData('position'),normals=shell.getVerticesData('normal');
  for(const sign of [-1,1]){
   const faceZ=sign*Math.max(...positions.filter((_,i)=>i%3===2).map(Math.abs));let flat=0;
   for(let i=0;i<positions.length;i+=3)if(Math.abs(positions[i+2]-faceZ)<.00001&&Math.abs(normals[i])<.00001&&Math.abs(normals[i+1])<.00001&&Math.abs(normals[i+2]-sign)<.00001)flat++;
   assert.ok(flat>=9,'All cap vertices must share a perpendicular normal to avoid pinched highlights');
  }
 }finally{scene.dispose();engine.dispose();}
});
test('baked library thumbnails match the production geometry and contain valid PNGs',async()=>{
 const manifest=JSON.parse(await readFile('public/cad-components/manifest.json','utf8'));
 assert.deepEqual([...manifest.templates].sort(),cadTemplates.map(t=>t.key).sort());
 for(const [name,hash] of Object.entries(manifest.sources))assert.equal(createHash('sha256').update((await readFile('src/quotation/'+name,'utf8')).replace(/\r\n/g,'\n')).digest('hex'),hash,'Regenerate CAD thumbnails after changing '+name);
 for(const key of manifest.templates){const png=await readFile('public/cad-components/'+key+'.png');assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(png.readUInt32BE(16),160);assert.equal(png.readUInt32BE(20),144);}
});
test('slotted duct pieces stay inside their placed footprint after merging',()=>{
 const engine=new NullEngine(),scene=new Scene(engine),doc=initialCad({width:800,height:800,depth:300}),entity={id:'duct',kind:'duct',x:390,y:690,width:300,height:40,depth:80,rotation:0,cover:false};
 try{
  const root=previewGeometry(scene,entity,doc);root.computeWorldMatrix(true);
  for(const piece of root.getChildMeshes()){piece.computeWorldMatrix(true);const b=piece.getBoundingInfo().boundingBox;assert.ok(b.minimumWorld.x>=-10.01&&b.maximumWorld.x<=290.01);assert.ok(b.minimumWorld.y>=-330.01&&b.maximumWorld.y<=-289.99,'Merging must not bake the placement offset into the wall fingers');}
 }finally{scene.dispose();engine.dispose();}
});
