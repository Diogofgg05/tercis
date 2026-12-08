"""Build a portable, source-linked visual review from the actual QA captures."""
import argparse,json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'output/design-review'
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--local-revision',action='store_true',help='Compare the previous design with local revision 2 without replacing the published review.')
parser.add_argument('--compact',action='store_true',help='Compare revision 2 with the current compact composition and empty states.')
options=parser.parse_args()
folders={'before':'revision-1','after':'revision-2','states':'revision-2-states'} if options.local_revision else {'before':'before','after':'after','states':'states'}
if options.compact:folders={'before':'revision-2','after':'compact','states':'compact-states'}
areas={'dashboard':'Visão geral','budgets':'Orçamentos','companies':'Clientes','catalog':'Catálogo','team':'Equipa','reports':'Relatórios','access':'Perfis e acessos','settings':'Definições','chat':'Mensagens'}
states=sorted(str(path.relative_to(OUT)).replace('\\','/') for path in (OUT/folders['states']).glob('*.png'))
if options.local_revision or options.compact:
 states+=sorted(str(path.relative_to(OUT)).replace('\\','/') for path in (OUT/'automatic-notifications').glob('*.png'))
if options.compact:
 states+=sorted(str(path.relative_to(OUT)).replace('\\','/') for path in (OUT/'compact-empty').glob('*.png'))
 states+=sorted(str(path.relative_to(OUT)).replace('\\','/') for path in (OUT/'compact-wide').glob('*.png'))
audits=[]
for path in [OUT/folders['after']/'accessibility.json',OUT/folders['states']/'accessibility.json']+([OUT/'automatic-notifications/accessibility.json'] if options.local_revision or options.compact else [])+([OUT/'compact-empty/accessibility.json',OUT/'compact-wide/accessibility.json'] if options.compact else []):
 if path.exists():audits+=json.loads(path.read_text(encoding='utf8'))
data={'areas':areas,'states':states,'folders':folders,'available':{version:sorted(p.name for p in (OUT/folders[version]).glob('*.png')) for version in ['before','after']},'captures':len(list((OUT/folders['after']).glob('*.png')))+len(states),'scans':len(audits),'violations':sum(len(row['violations']) for row in audits)}
template='''<!doctype html>
<html lang="pt"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tercis Studio — revisão visual</title><style>
*{box-sizing:border-box}body{margin:0;background:#f5f4f0;color:#182536;font:15px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}header{padding:44px max(24px,5vw);background:#142236;color:#f5f7ff}header small{color:#b1dacf;letter-spacing:.14em}h1{font-size:clamp(30px,4vw,48px);line-height:1.1;letter-spacing:-.05em;margin:12px 0 20px}header p{max-width:850px;color:#c5d5e5}header a{color:#bcd5ff}main{max-width:1600px;margin:auto;padding:28px max(20px,3vw)}section{margin-bottom:40px}h2{font-size:22px;letter-spacing:-.03em}p{max-width:1000px}.stats,.controls{display:flex;gap:14px;flex-wrap:wrap}.stats>div{background:white;padding:18px 24px;border:1px solid #dce1df;border-radius:14px;min-width:175px}.stats strong{display:block;font-size:28px;color:#275be0}.controls{align-items:end;margin:20px 0}.controls label{display:flex;flex-direction:column;font-size:12px;gap:7px}select{font:inherit;color:#182536;background:white;border:1px solid #b8c4c9;border-radius:9px;padding:10px 14px;min-height:44px;min-width:200px}a{color:#1947bd}a:focus-visible,select:focus-visible{outline:3px solid #275be0;outline-offset:3px}.comparison{display:grid;grid-template-columns:1fr 1fr;gap:20px}figure{margin:0;border:1px solid #dce1df;border-radius:16px;background:white;overflow:hidden}figcaption{padding:14px 18px;font-weight:650;border-bottom:1px solid #dce1df}.capture{height:650px;overflow:auto;background:#eceeea;padding:8px}.capture img{display:block;width:100%;height:auto}.capture .mobile{max-width:390px;margin:auto}.capture .tablet{max-width:768px;margin:auto}.capture p{padding:20px}.caption{font-size:12px;color:#526276}.state-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(235px,1fr));gap:16px}.state-grid a{display:block;overflow:hidden;border:1px solid #dce1df;border-radius:14px;background:white;text-decoration:none}.state-grid img{width:100%;height:220px;object-fit:contain;background:#eeefeb;display:block}.state-grid span{display:block;font-size:12px;padding:12px 15px}footer{font-size:12px;color:#526276;margin-top:40px}@media(max-width:700px){.comparison{grid-template-columns:1fr}.capture{height:500px}.controls label,select{width:100%}.stats>div{flex:1;min-width:140px}header{padding:32px 22px}}
</style><header><small>TERCIS / ESTÚDIO DE PRODUTO</small><h1>Precisão, com espaço para decidir.</h1><p>Revisão do redesign · 28 de novembro de 2026. Componentes reais, dados sintéticos e transporte isolado. As capturas não contêm dados de clientes reais nem demonstram uma sessão de produção.</p><a href="../../docs/design-tercis-studio.md">Direção, 16 critérios de avaliação, testes e limitações →</a></header>
<main><section><div class="stats"><div><strong>50</strong>capturas atuais</div><div><strong id="scans"></strong>verificações axe</div><div><strong id="violations"></strong>violações automáticas</div><div><strong>130</strong>testes de frontend</div></div><p class="caption">A avaliação automática não substitui revisão com leitores de ecrã ou dispositivos físicos. Os relatórios preservam também os resultados inconclusivos para revisão humana.</p></section>
<section><h2>Antes e depois, área a área</h2><p>Escolhe a área e a dimensão. Cada imagem abre na resolução original. Os dados de referência foram corrigidos entre as capturas: compara a composição e a legibilidade, sem interpretar diferenças de valores como resultados financeiros.</p><div class="controls"><label>Área<select id="area"></select></label><label>Dimensão<select id="width"><option value="1440">Desktop · 1440 px</option><option value="768">Tablet · 768 px</option><option value="390">Telemóvel · 390 px</option></select></label></div><div class="comparison"><figure><figcaption>Referência anterior</figcaption><div class="capture" id="before"></div></figure><figure><figcaption>Tercis Studio</figcaption><div class="capture" id="after"></div></figure></div></section>
<section><h2>Estados, detalhes e janelas</h2><p>Autenticação, MFA, recuperação, administração, editor, consulta, produto, drawer, pesquisa, notificações e rede.</p><div class="state-grid" id="states"></div></section>
<footer><a href="after/accessibility.json">Auditoria das áreas</a> · <a href="states/accessibility.json">Auditoria dos estados</a> · <a href="states/motion-performance.json">Amostra de movimento</a><p>Galeria local de revisão. A aplicação continua a usar os serviços e permissões reais no site publicado.</p></footer></main>
<script>const review=__DATA__;document.querySelector('#scans').textContent=review.scans;document.querySelector('#violations').textContent=review.violations;
const area=document.querySelector('#area'),width=document.querySelector('#width');for(const [value,label] of Object.entries(review.areas)){const option=document.createElement('option');option.value=value;option.textContent=label;area.append(option);}
function render(){for(const version of ['before','after']){const container=document.querySelector('#'+version);container.replaceChildren();if(version==='before'&&width.value==='768'){const note=document.createElement('p');note.textContent='A referência anterior foi capturada em desktop e telemóvel. A versão atual inclui também tablet.';container.append(note);continue;}const link=document.createElement('a'),img=document.createElement('img');link.href=version+'/'+area.value+'-'+width.value+'.png';link.target='_blank';link.rel='noopener';img.src=link.href;img.alt=review.areas[area.value]+' · '+width.value+' px · '+version;img.className=width.value==='390'?'mobile':width.value==='768'?'tablet':'';link.append(img);container.append(link);}}
area.addEventListener('change',render);width.addEventListener('change',render);render();for(const path of review.states){const link=document.createElement('a'),img=document.createElement('img'),label=document.createElement('span');link.href=path;link.target='_blank';link.rel='noopener';img.src=path;img.loading='lazy';img.alt=path.split('/').pop().replace('.png','').replaceAll('-',' ');label.textContent=img.alt;link.append(img,label);document.querySelector('#states').append(link);}</script></html>'''
OUT.mkdir(parents=True,exist_ok=True)
template=template.replace("version==='before'&&width.value==='768'","!review.available[version].includes(area.value+'-'+width.value+'.png')")
template=template.replace("link.href=version+'/'","link.href=review.folders[version]+'/'")
template=template.replace('<strong>50</strong>',f'<strong>{data["captures"]}</strong>')
if options.local_revision or options.compact:
 template=template.replace('design-tercis-studio.md','design-local-revisao-2.md')
 template=template.replace('Referência anterior</figcaption>','Versão anterior</figcaption>').replace('Tercis Studio</figcaption>','Revisão local 2</figcaption>')
 template=template.replace('Revisão do redesign ·','Segunda revisão local ·')
 template=template.replace('Os dados de referência foram corrigidos entre as capturas: compara a composição e a legibilidade, sem interpretar diferenças de valores como resultados financeiros.','As duas versões usam o mesmo cenário de demonstração. Compara a composição, o espaço disponível e a legibilidade.')
 template=template.replace('A aplicação continua a usar os serviços e permissões reais no site publicado.','Esta revisão está apenas no projeto local. A versão publicada não foi alterada.')
 for folder in ['after','states']:
  template=template.replace('href="'+folder+'/', 'href="'+folders[folder]+'/')
if options.compact:
 template=template.replace('</style>','.stats,main>section:first-child{display:none}header{padding:22px 28px}h1{font-size:30px;margin:8px 0 12px}header p{margin:8px 0}main{padding:16px 24px}.controls{margin:12px 0}.capture{height:min(680px,calc(100dvh - 300px))}</style>')
 template=template.replace('design-local-revisao-2.md','design-compacto-local.md')
 template=template.replace('Segunda revisão local · 28 de novembro de 2026.','Composição local · 29 de novembro de 2026.')
 template=template.replace('Revisão local 2</figcaption>','Composição atual</figcaption>')
 template=template.replace('Precisão, com espaço para decidir.','Menos espaço perdido. Mais trabalho à vista.')
 template=template.replace('Direção, 16 critérios de avaliação, testes e limitações','Alterações por página e validação')
 template=template.replace("width.addEventListener('change',render);render();","width.addEventListener('change',render);area.value='settings';render();")
 template=template.replace("img.alt=path.split('/')", "img.alt=(path.startsWith('compact-empty/')?'Sem registos · ':path.startsWith('compact-wide/')?'Desktop 1920 · ':'')+path.split('/')")
destination=OUT/('compact.html' if options.compact else 'revision-2.html' if options.local_revision else 'index.html')
destination.write_text(template.replace('__DATA__',json.dumps(data,ensure_ascii=False).replace('</','<\\/')),encoding='utf8')
print(json.dumps({'gallery':str(destination),'captures':data['captures'],'states':len(states),'scans':data['scans'],'violations':data['violations']}))
