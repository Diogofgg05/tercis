"""Preserve a bounded, inspectable set of real browser evidence in the repo."""
import hashlib,json,shutil,subprocess
from pathlib import Path
from html import escape

root=Path(__file__).resolve().parents[1]
out=root/'docs/assets/tercis-ui-20261203';out.mkdir(parents=True,exist_ok=True)
before=root/'.tools.local/worktrees/global-ui-before-20261203/output/design-review/global-system-before'
after=root/'output/design-review/global-system-final'
entries=[]
labels={'dashboard':'Visão geral','budgets':'Orçamentos','companies':'Clientes','catalog':'Catálogo','team':'Equipa','reports':'Relatórios','access':'Perfis e acessos','settings':'Definições','chat':'Mensagens'}
for key,label in labels.items():
 for width in [1440,390]:
  for stage,source in [('before',before),('after',after)]:
   name=f'{stage}-{key}-{width}.png';shutil.copy2(source/f'{key}-{width}.png',out/name)
   entries.append({'view':key,'label':label,'width':width,'stage':stage,'file':name})
for folder,names in [('global-system-components',['components-1440.png','components-390.png']),('global-system-auth',['mfa-390.png','recovery-1440.png']),('quotation-studio-3',['panels-1440.png','panels-390.png']),('global-system-roles',['admin-summary-1440.png','admin-services-390.png','client-list-1440.png','client-detail-390.png'])]:
 for name in names:
  source=root/'output/design-review'/folder/name
  if source.exists():shutil.copy2(source,out/name)
reports={'before':before/'review-result.json','after':after/'review-result.json','empty':root/'output/design-review/global-system-empty/review-result.json','stress':root/'output/design-review/global-system-stress/review-result.json','components':root/'output/design-review/global-system-components/results.json','auth':root/'output/design-review/global-system-auth/results.json','roles':root/'output/design-review/global-system-roles/results.json','studio':root/'output/design-review/quotation-studio-3/results.json','controls':root/'output/design-review/global-system-controls/result.json','public-a11y':root/'output/design-review/global-system-public/accessibility.json','bundle':root/'output/design-review/global-system/bundle.json','performance':root/'output/design-review/global-system/performance.json','dependencies':root/'output/design-review/global-system/dependencies.json'}
for label,source in reports.items():shutil.copy2(source,out/(label+'.json'))
changed=subprocess.check_output(['git','diff','--name-only','4e86f5e','HEAD','--','.github','package.json','package-lock.json','tailwind.config.js','src','scripts','tests','supabase','public/preview'],cwd=root,text=True,encoding='utf8')
(out/'changed-files.txt').write_text(changed,encoding='utf8')
for name,log in {'build':'global-design-build-final','typecheck':'global-design-typecheck-final','lint':'global-design-lint-final','frontend':'global-design-tests-final','quote-experience':'global-quote_experience','module-integration':'global-module_integration_phase30','controls':'global-premium_controls','public':'public-final'}.items():
 source=root/'.tools.local'/(log+'.log')
 if source.exists():(out/(name+'.txt')).write_text(source.read_text(encoding='utf-16'),encoding='utf8')
manifest={'baseline':'Preserved pre-redesign WIP source reconstructed over 4e86f5e; not the clean commit alone. Synthetic transport, real UI and browser. No hosted authentication or production data.','files':{}}
for file in sorted(out.iterdir()):
 if file.suffix in ['.png','.json','.txt'] and file.name!='manifest.json':manifest['files'][file.name]={'bytes':file.stat().st_size,'sha256':hashlib.sha256(file.read_bytes()).hexdigest()}
(out/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
options=''.join(f'<option value="{key}">{escape(label)}</option>' for key,label in labels.items())
html='''<!doctype html><html lang="pt"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TERCIS UI — comparação real</title><style>body{margin:0;background:#f7f9f8;color:#17231d;font:16px/1.5 system-ui}header{padding:24px;max-width:1400px;margin:auto}h1{margin:0 0 8px}p{max-width:900px}label{display:inline-flex;gap:8px;margin:12px 20px 12px 0}select,a{font:inherit}select{padding:8px;border:1px solid #7f9276;border-radius:8px;background:white}main{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;padding:0 24px 24px}figure{margin:0}figcaption{font-weight:600;padding:8px 0}img{width:100%;height:auto;border:1px solid #dce4da;border-radius:8px}a{color:#166534}@media(max-width:768px){main{grid-template-columns:1fr}}</style><header><h1>TERCIS UI · antes e depois</h1><p>Capturas reais do navegador com dados de teste. O “antes” foi reconstruído a partir da cópia de trabalho preservada, sobre a base 4e86f5e; inclui trabalho anterior ainda não commitado. Não representa o commit limpo nem valida contas reais.</p><label>Página <select id="view">OPTIONS</select></label><label>Largura <select id="width"><option>1440</option><option>390</option></select></label><p><a href="../../tercis-ui-design-system.md">Documentação técnica</a> · <a href="../../tercis-ui-validacao-20261203.md">Validação e limitações</a> · <a href="manifest.json">Hashes dos artefactos</a></p></header><main><figure><figcaption>Antes</figcaption><a id="before-link"><img id="before" alt="Captura anterior"></a></figure><figure><figcaption>Depois</figcaption><a id="after-link"><img id="after" alt="Captura após a revisão"></a></figure></main><script>const view=document.querySelector('#view'),width=document.querySelector('#width');function render(){for(const stage of ['before','after']){const file=stage+'-'+view.value+'-'+width.value+'.png';document.getElementById(stage).src=file;document.getElementById(stage+'-link').href=file;}}view.onchange=width.onchange=render;render();</script></html>'''
(out/'index.html').write_text(html.replace('OPTIONS',options),encoding='utf8')
print(f'Preserved {len(manifest["files"])} files with SHA-256; gallery: {out.relative_to(root)}/index.html')
