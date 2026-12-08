// Prepare a reviewable photo-only update; never connects to Supabase itself.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
const json=async name=>JSON.parse(await readFile('data/'+name,'utf8'));
const photos=[...await json('abb-product-photos.json'),...await json('vendor-product-photos.json')];
const records=(await Promise.all(['reference-details.json','additional-components.json','abb-expanded-components.json'].map(json))).flat();
const entries=photos.map(p=>{
 const row=records.find(r=>r.brand===p.manufacturer&&r.reference===p.reference&&r.image_url===p.path);
 if(!row)throw new Error('Verified photo has no matching catalog row: '+p.reference);
 return {reference:row.reference,code:row.code,brand:row.brand,path:p.path,caption:row.image_caption};
});
const payload=JSON.stringify(entries),paths=JSON.stringify([...new Set([...photos.map(p=>p.path),...await json('unverified-family-photos.json')])]);
const sql=`DO $photo_sync$
DECLARE v_org uuid:='00000000-0000-4000-8000-000000000900'; v_before text; v_after text; v_count integer; v_updated integer;
BEGIN
 LOCK TABLE public.custom_catalog_items IN SHARE ROW EXCLUSIVE MODE;
 SELECT count(*),md5(jsonb_agg(to_jsonb(c)-'image_url'-'image_caption' ORDER BY id)::text) INTO v_count,v_before FROM public.custom_catalog_items c;
 UPDATE public.custom_catalog_items c SET image_url=i.path,image_caption=i.caption
 FROM jsonb_to_recordset($photos$${payload}$photos$::jsonb) AS i(reference text,code text,brand text,path text,caption text)
 WHERE c.organization_id=v_org AND c.active AND upper(c.brand)=upper(i.brand) AND upper(c.reference)=i.reference AND upper(c.code)=i.code
 AND (coalesce(c.image_url,'')='' OR c.image_url IN(SELECT jsonb_array_elements_text($paths$${paths}$paths$::jsonb)))
 AND (c.image_url IS DISTINCT FROM i.path OR c.image_caption IS DISTINCT FROM i.caption);
 GET DIAGNOSTICS v_updated=ROW_COUNT;
 SELECT md5(jsonb_agg(to_jsonb(c)-'image_url'-'image_caption' ORDER BY id)::text) INTO v_after FROM public.custom_catalog_items c;
 IF v_before IS DISTINCT FROM v_after OR v_count<>(SELECT count(*) FROM public.custom_catalog_items) THEN RAISE EXCEPTION 'Non-photo fields changed; rolling back';END IF;
 RAISE NOTICE 'Updated % reviewed photo associations',v_updated;
END $photo_sync$;
SELECT count(*) AS active_total,count(*) FILTER(WHERE coalesce(image_url,'')<>'') AS illustrated
FROM public.custom_catalog_items WHERE organization_id='00000000-0000-4000-8000-000000000900' AND active;
`;
await mkdir('.tools.local',{recursive:true});
await writeFile('.tools.local/sync-reviewed-catalog-photos.sql',sql);
console.log(JSON.stringify({reviewedReferences:entries.length,file:'.tools.local/sync-reviewed-catalog-photos.sql',databaseContacted:false}));
