import {Engine} from '@babylonjs/core/Engines/engine';
import {Scene} from '@babylonjs/core/scene';
import {ArcRotateCamera} from '@babylonjs/core/Cameras/arcRotateCamera';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {Color4} from '@babylonjs/core/Maths/math.color';
import {Camera} from '@babylonjs/core/Cameras/camera';
import {previewGeometry} from './panelBabylonGeometry';
import {initialCad,instantiate} from './panelCadModel';
import type {CadTemplate} from './panelCadModel';

const cache=new Map<string,string>();
type Job={template:CadTemplate;signal:AbortSignal;resolve:(url:string)=>void;reject:(reason:unknown)=>void};
const jobs:Job[]=[];let running=false;
/** One temporary WebGL context serves the whole library and is released after the batch. */
export function componentThumbnail(template:CadTemplate,signal:AbortSignal):Promise<string>{
 const cached=cache.get(template.key);if(cached)return Promise.resolve(cached);
 return new Promise((resolve,reject)=>{jobs.push({template,signal,resolve,reject});if(!running)void drain();});
}
async function drain(){
 running=true;let engine:Engine|undefined;
 try{
  const canvas=document.createElement('canvas');canvas.width=160;canvas.height=144;engine=new Engine(canvas,true,{preserveDrawingBuffer:true,stencil:false});engine.setSize(160,144);
  while(jobs.length){const job=jobs.shift()!;if(job.signal.aborted){job.reject(new DOMException('Cancelled','AbortError'));continue;}let scene:Scene|undefined;
   try{
    scene=new Scene(engine);scene.clearColor=new Color4(.956,.969,.96,1);
    const template=job.template,doc=initialCad({}),entity=instantiate(template,'thumbnail',doc.cabinet.width/2-template.width/2,doc.cabinet.height/2-template.height/2),root=previewGeometry(scene,entity,doc);root.position.set(0,0,template.depth/2);
    const camera=new ArcRotateCamera('Miniatura',-Math.PI/2-.38,Math.PI/2-.18,1000,Vector3.Zero(),scene);camera.mode=Camera.ORTHOGRAPHIC_CAMERA;camera.minZ=.1;camera.maxZ=10000;
    const extent=Math.max(template.height,template.width/1.11,template.depth*.6)*.68;camera.orthoTop=extent;camera.orthoBottom=-extent;camera.orthoLeft=-extent*160/144;camera.orthoRight=extent*160/144;
    new HemisphericLight('Ambiente',new Vector3(0,1,-1),scene).intensity=1.2;new DirectionalLight('Recorte',new Vector3(.3,-.6,1),scene).intensity=2;
    await ready(scene,job.signal);if(job.signal.aborted)throw new DOMException('Cancelled','AbortError');scene.render();scene.render();const url=canvas.toDataURL('image/png');cache.set(template.key,url);if(cache.size>64)cache.delete(cache.keys().next().value!);job.resolve(url);
   }catch(error){job.reject(error);}finally{scene?.dispose();}
  }
 }catch(error){for(const job of jobs.splice(0))job.reject(error);}finally{engine?.dispose();running=false;}
}
function ready(scene:Scene,signal:AbortSignal){return new Promise<void>((resolve,reject)=>{const timeout=setTimeout(()=>finish(new Error('Thumbnail render timeout')),8000),cancel=()=>finish(new DOMException('Cancelled','AbortError'));function finish(error?:Error){clearTimeout(timeout);signal.removeEventListener('abort',cancel);if(error)reject(error);else resolve();}signal.addEventListener('abort',cancel,{once:true});scene.executeWhenReady(()=>finish());});}
