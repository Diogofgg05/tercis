import type {Scene} from '@babylonjs/core/scene';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import {Color3} from '@babylonjs/core/Maths/math.color';
import '@babylonjs/core/Engines/Extensions/engine.rawTexture';

const maps=new WeakMap<Scene,Map<string,{normal:RawTexture;roughness:RawTexture}>>();
function microtexture(scene:Scene,metal:boolean){
 let cache=maps.get(scene);if(!cache){cache=new Map();maps.set(scene,cache);}const key=metal?'metal':'polymer',cached=cache.get(key);if(cached)return cached;
 const size=64,normal=new Uint8Array(size*size*3),rough=new Uint8Array(size*size*3);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*3,n=Math.sin(x*12.9898+y*78.233)*43758.5453,grain=n-Math.floor(n);normal.set([128+(grain-.5)*(metal?2:3),128+(Math.sin(x*63.3+y*17.1)*.5)*(metal?1:2),255],i);rough.set([255,metal?215+grain*35:232+grain*20,255],i);}
 const bump=RawTexture.CreateRGBTexture(normal,size,size,scene,true,false,Texture.TRILINEAR_SAMPLINGMODE),surface=RawTexture.CreateRGBTexture(rough,size,size,scene,true,false,Texture.TRILINEAR_SAMPLINGMODE);bump.name='Micrograin '+key;surface.name='Roughness '+key;bump.gammaSpace=surface.gammaSpace=false;bump.wrapU=bump.wrapV=surface.wrapU=surface.wrapV=Texture.WRAP_ADDRESSMODE;bump.uScale=bump.vScale=surface.uScale=surface.vScale=5;bump.level=.035;
 const value={normal:bump,roughness:surface};cache.set(key,value);return value;
}
/** PBR colours are linear; authored hex colours are sRGB. */
export function industrialMaterial(scene:Scene,color:string,metal=0,roughness=metal?.36:.68){
 const name=`cad:${color}:${metal}:${roughness}`,existing=scene.getMaterialByName(name);if(existing)return existing;
 const material=new PBRMaterial(name,scene);material.albedoColor=Color3.FromHexString(color).toLinearSpace();material.metallic=metal;material.roughness=roughness;
 if(scene.getEngine().getClassName()!=='NullEngine'){const textures=microtexture(scene,metal>.5);if(roughness<.9)material.bumpTexture=textures.normal;material.metallicTexture=textures.roughness;material.useRoughnessFromMetallicTextureAlpha=false;material.useRoughnessFromMetallicTextureGreen=true;material.useMetallnessFromMetallicTextureBlue=true;material.environmentIntensity=metal>.5?.9:.65;}
 return material;
}
