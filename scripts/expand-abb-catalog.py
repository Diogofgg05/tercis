"""Extract published type/order pairs. Never manufacture catalogue combinations or prices.
Requires PyMuPDF; usage: python scripts/expand-abb-catalog.py <official-pdf>.
"""
import json, pathlib, re, sys
import pymupdf

root = pathlib.Path(__file__).resolve().parents[1]
source = json.loads((root/'data/reference-details.json').read_text(encoding='utf-8'))[0]['source_url']
existing = json.loads((root/'data/reference-details.json').read_text(encoding='utf-8')) + json.loads((root/'data/additional-components.json').read_text(encoding='utf-8'))
known = {r['reference'] for r in existing}
rows, rejected, seen_models = [], [], set()
doc = pymupdf.open(sys.argv[1])
for page in doc:
    for model, order in re.findall(r'(S20[1-4](?:M|P)?-[BCDKZ][0-9.]+)[^\n]*\n(2CDS\d{6}R\d{4})\b', page.get_text()):
        if order in known or model in seen_models:
            continue
        poles, curve, amps = re.fullmatch(r'S20([1-4])(?:M|P)?-([BCDKZ])([0-9.]+)', model).groups()
        # Published catalogues contain occasional typos. Skip inconsistent order/current pairs.
        current_code = {'0.5':'098','1.6':'097'}.get(amps, str(int(float(amps))).zfill(3))
        if curve in 'BCD' and order[-4:-1] != current_code:
            rejected.append({'model':model,'order':order,'page':page.number+1})
            continue
        known.add(order); seen_models.add(model)
        rows.append(dict(code='ABB-'+model,reference=order,description=f'Disjuntor {model} · {poles} polo(s) · curva {curve} · {amps} A',brand='ABB',category='Disjuntores',sector='Eletricidade',unit='un',source_url=source+'#page='+str(page.number+1),specifications={'Modelo':model,'Polos':poles,'Curva':curve,'Corrente nominal':amps+' A','Página do catálogo':str(page.number+1)},image_url='',image_caption=''))
assert len(rows)+len(existing)>=640, f'Insufficient verified references: {len(rows)}'
(root/'data/abb-expanded-components.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
(root/'data/abb-expansion-provenance.json').write_text(json.dumps({'source_url':source,'checked_on':'2026-11-20','existing':len(existing),'added':len(rows),'total':len(existing)+len(rows),'rejected_inconsistent_pairs':rejected},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(f'{len(rows)} added; {len(rows)+len(existing)} total; {len(rejected)} inconsistent pairs excluded')
