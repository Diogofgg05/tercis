import {CreatePlane} from '@babylonjs/core/Meshes/Builders/planeBuilder';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {Color3} from '@babylonjs/core/Maths/math.color';
import type {Scene} from '@babylonjs/core/scene';
import type {TransformNode} from '@babylonjs/core/Meshes/transformNode';
export function attachDoorLogo(scene:Scene,parent:TransformNode,url:string,x:number,y:number,width:number){
 const mesh=CreatePlane('Identidade privada na porta',{width,height:width*.45},scene);mesh.parent=parent;mesh.position.set(x,y,-3.15);mesh.isPickable=false;
 const material=new StandardMaterial('Logótipo privado',scene),texture=new Texture(url,scene,false,true);texture.hasAlpha=true;material.diffuseTexture=texture;material.useAlphaFromDiffuseTexture=true;material.disableLighting=true;material.emissiveColor=Color3.White();material.diffuseColor=Color3.Black();material.backFaceCulling=true;mesh.material=material;
 texture.onLoadObservable.add(()=>{const size=texture.getSize();mesh.scaling.y=(size.height/size.width)/.45;});mesh.onDisposeObservable.add(()=>{material.dispose(false,false);texture.dispose();});
}
