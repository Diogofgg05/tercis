import type {Scene} from '@babylonjs/core/scene';
import {Color3,Color4} from '@babylonjs/core/Maths/math.color';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {SphericalPolynomial} from '@babylonjs/core/Maths/sphericalPolynomial';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight';
import {RawCubeTexture} from '@babylonjs/core/Materials/Textures/rawCubeTexture';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import {ImageProcessingConfiguration} from '@babylonjs/core/Materials/imageProcessingConfiguration';
import {Constants} from '@babylonjs/core/Engines/constants';
import '@babylonjs/core/Engines/Extensions/engine.rawTexture';
import '@babylonjs/core/Materials/Textures/baseTexture.polynomial';

let studioFaces:Uint8Array[]|undefined;
/** Local studio reflections, generated once per scene; no HDR downloads or probes. */
export function configureCadLighting(scene:Scene,thumbnail=false){
 scene.clearColor=thumbnail?new Color4(.95,.96,.95,1):new Color4(.88,.90,.90,1);
 const ambient=new HemisphericLight('Ambiente de estúdio',new Vector3(0,1,-.4),scene);ambient.intensity=.4;ambient.groundColor=new Color3(.23,.27,.29);
 const key=new DirectionalLight('Luz principal',new Vector3(.35,-.65,1),scene);key.intensity=1.6;key.diffuse=new Color3(1,.97,.92);key.position.set(-1000,1500,-2000);
 const fill=new DirectionalLight('Luz de recorte',new Vector3(-.8,-.1,-.5),scene);fill.intensity=.65;fill.diffuse=new Color3(.78,.87,1);
 const size=128,faces=studioFaces??[];
 if(!studioFaces)for(let face=0;face<6;face++){
  const data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const u=2*(x+.5)/size-1,v=2*(y+.5)/size-1;
   const direction=[new Vector3(1,-v,-u),new Vector3(-1,-v,u),new Vector3(u,1,v),new Vector3(u,-1,-v),new Vector3(u,-v,1),new Vector3(-u,-v,-1)][face].normalize();
   const softbox=Math.exp(-((direction.x+.45)**2/.08+(direction.y-.6)**2/.25+(direction.z+.65)**2/.25));
   const rim=Math.exp(-((direction.x-.8)**2/.08+(direction.y-.2)**2/.9+(direction.z-.4)**2/.4));
   const level=Math.min(1,.18+.12*(direction.y+1)+softbox*.68+rim*.45),i=(y*size+x)*4;
   data.set([level*244,level*250,level*255,255],i);
  }faces.push(data);
 }studioFaces=faces;
 const environment=new RawCubeTexture(scene,faces,size,Constants.TEXTUREFORMAT_RGBA,Constants.TEXTURETYPE_UNSIGNED_BYTE,true,false,Texture.TRILINEAR_SAMPLINGMODE);environment.name='TERCIS · studio procedural';environment.gammaSpace=false;
 const irradiance=new SphericalPolynomial();irradiance.addAmbient(new Color3(.28,.30,.32));environment.sphericalPolynomial=irradiance;scene.environmentTexture=environment;scene.environmentIntensity=.85;
 scene.imageProcessingConfiguration.toneMappingEnabled=true;scene.imageProcessingConfiguration.toneMappingType=ImageProcessingConfiguration.TONEMAPPING_ACES;scene.imageProcessingConfiguration.exposure=1;scene.imageProcessingConfiguration.contrast=1.15;
}
