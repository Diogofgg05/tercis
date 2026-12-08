"""Download unmodified product photographs published on ABB product pages.
Uses PyMuPDF only to validate dimensions. No upscaling or image generation.
"""
import hashlib,json,pathlib,re,sys,urllib.request
import pymupdf
root=pathlib.Path(__file__).resolve().parents[1]
assets=[('2CDS251001R0164','S201-C16',1,'9PAA00000003068_720x540.png','abb-s201-540.png'),('2CDS252001R0064','S202-C6',2,'9PAA00000010080_720x540.png','abb-s202-540.png'),('2CDS253001R0164','S203-C16',3,'9PAA00000167682_720x540.jpg','abb-s203-540.jpg'),('2CDS251001R0255','S201-B25',1,'9PAA00000098048_720x540.jpg','abb-2cds251001r0255.jpg')]
manifest=[p for p in json.loads((root/'data/abb-product-photos.json').read_text(encoding='utf-8')) if p['reference'] not in {a[0] for a in assets}]
for reference,model,poles,asset,name in assets:
    url='https://cdn.productimages.abb.com/'+asset
    data=urllib.request.urlopen(url,timeout=30).read()
    image=pymupdf.Pixmap(data)
    if min(image.width,image.height)<540:raise ValueError('Source resolution is too small: '+asset)
    (root/'public/catalog'/name).write_bytes(data)
    manifest.append(dict(path='/catalog/'+name,manufacturer='ABB',reference=reference,model=model,verified_marking=model.split('-')[1],family=f'S20{poles}',poles=poles,width=image.width,height=image.height,source_url=url,product_url='https://new.abb.com/products/'+reference+'/'+model.lower(),sha256=hashlib.sha256(data).hexdigest(),bytes=len(data),checked_on='2026-11-20'))
    print(name,image.width,image.height,len(data))
(root/'data/abb-product-photos.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
rows=[]
photos=json.loads((root/'data/catalog-images.json').read_text(encoding='utf-8'))
shared={p['path'] for p in photos if len(set(p.get('codes',[])))>1}
blocked=root/'data/unverified-family-photos.json'
if blocked.exists():shared.update(json.loads(blocked.read_text(encoding='utf-8')))
for filename in ['reference-details.json','additional-components.json','abb-expanded-components.json']:
    for row in json.loads((root/'data'/filename).read_text(encoding='utf-8')):
        if row.get('image_url') and re.search(r'fam[ií]lia|ilustrativ|podem variar|dependem|representaç',row.get('image_caption',''),re.I):shared.add(row['image_url'])
(root/'data/unverified-family-photos.json').write_text(json.dumps(sorted(shared),indent=2)+'\n',encoding='utf-8')
for filename in ['reference-details.json','additional-components.json','abb-expanded-components.json']:
    records=json.loads((root/'data'/filename).read_text(encoding='utf-8'))
    for row in records:
        exact=next((p for p in manifest if p['reference']==row['reference'] and p['manufacturer']==row['brand']),None)
        if exact:
            row['image_url']=exact['path'];row['image_caption']='Fotografia verificada: ABB '+exact['model']+' · '+exact['reference']+'.'
        elif row['image_url'] in shared:
            row['image_url']='';row['image_caption']='Sem fotografia verificada para esta referência.'
    rows+=records
    (root/'data'/filename).write_text(json.dumps(records,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
for photo in manifest:
    photos=[p for p in photos if p['path']!=photo['path']]
    photos.append(dict(path=photo['path'],codes=[r['code'] for r in rows if r['image_url']==photo['path']],reference=photo['reference'],caption='Fotografia verificada ABB '+photo['model'],source_url=photo['source_url'],manufacturer='ABB',checked_on=photo['checked_on']))
(root/'data/catalog-images.json').write_text(json.dumps(photos,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
display=manifest+json.loads((root/'data/vendor-product-photos.json').read_text(encoding='utf-8'))
(root/'data/product-photo-display.json').write_text(json.dumps([{k:p[k] for k in ['path','manufacturer','reference','model','width','height']} for p in display],separators=(',',':'))+'\n',encoding='utf-8')
