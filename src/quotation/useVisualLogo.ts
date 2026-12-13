import {useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';
import {readVisualAsset} from './visualRequests';
export function useVisualLogo(id?:string){const [url,setUrl]=useState('');useEffect(()=>{let alive=true;setUrl('');if(id)void readVisualAsset(supabase,id).then(async({asset,blob})=>{if(asset.kind!=='logo'||!['image/png','image/jpeg','image/webp'].includes(asset.mime))throw Error('Imagem inválida');const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(Error('Imagem indisponível'));reader.readAsDataURL(blob);});if(alive)setUrl(data);}).catch(()=>{});return()=>{alive=false;};},[id]);return url;}
