import type {Scene} from '@babylonjs/core/scene';
import type {ArcRotateCamera} from '@babylonjs/core/Cameras/arcRotateCamera';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight';
import {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import {DefaultRenderingPipeline} from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';
import {CreateGround} from '@babylonjs/core/Meshes/Builders/groundBuilder';
import {industrialMaterial} from './panelCadMaterials';
import type {CadDocument} from './panelCadModel';
import type {CadQuality} from './panelVisualExperience';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';

export function createCadQuality(scene:Scene,camera:ArcRotateCamera,quality:CadQuality,doc:CadDocument){
 const engine=scene.getEngine(),large=doc.entities.length>250,rich=(quality==='high'||quality==='presentation')&&!large,span=Math.max(doc.cabinet.width,doc.cabinet.height,doc.cabinet.depth);
 engine.setHardwareScalingLevel(quality==='performance'?1.5:quality==='presentation'&&!large?.75:1);
 const pipeline=new DefaultRenderingPipeline('Qualidade industrial',false,scene,[camera]);pipeline.fxaaEnabled=true;pipeline.samples=rich?4:1;pipeline.bloomEnabled=false;pipeline.imageProcessingEnabled=false;
 const floor=CreateGround('Piso de estúdio',{width:span*8,height:span*8},scene);floor.position.y=-doc.cabinet.height/2-(doc.cabinet.plinth?105:25);floor.position.z=doc.cabinet.depth/2;floor.material=industrialMaterial(scene,'#dbe0de',0,.95);floor.receiveShadows=true;floor.isPickable=false;
 const key=scene.getLightByName('Luz principal');let shadow:ShadowGenerator|undefined,disposed=false,disposeAo:(()=>void)|undefined;
 if(key instanceof DirectionalLight&&quality!=='performance'&&!large){key.shadowMinZ=1;key.shadowMaxZ=span*8;key.shadowFrustumSize=span*2.8;shadow=new ShadowGenerator(rich?2048:1024,key);shadow.usePercentageCloserFiltering=true;shadow.filteringQuality=rich?ShadowGenerator.QUALITY_HIGH:ShadowGenerator.QUALITY_MEDIUM;shadow.bias=.0012;shadow.normalBias=1.2;shadow.setDarkness(.30);}
 if(rich&&engine.getCaps().drawBuffersExtension)void import('@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline').then(({SSAO2RenderingPipeline})=>{if(disposed)return;const ao=new SSAO2RenderingPipeline('Oclusão industrial',scene,{ssaoRatio:.5,blurRatio:.5},[camera]);ao.radius=14;ao.totalStrength=.35;ao.samples=8;ao.expensiveBlur=false;disposeAo=()=>ao.dispose();}).catch(()=>{});
 return {update(meshes:AbstractMesh[],surface:'plate'|'door'|'final'){
  floor.setEnabled(surface==='final');for(const mesh of meshes)mesh.receiveShadows=mesh===floor||mesh.name==='Chapa de montagem'||mesh.name==='Folha da porta'||Boolean(mesh.metadata?.cadId);const map=shadow?.getShadowMap();if(map)map.renderList=meshes.filter(mesh=>mesh.isVisible&&mesh.isEnabled()&&mesh.getTotalVertices()>0&&mesh!==floor);
 },dispose(){disposed=true;disposeAo?.();shadow?.dispose();pipeline.dispose();floor.dispose(false);}};
}
