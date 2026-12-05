import json,sys,threading,os,shutil
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect
sys.path.insert(0,str(Path('tests/e2e').resolve()))
from design_fixtures import seed_design_workspace
OUT=Path(os.environ.get('TERCIS_AUDIT_OUTPUT','.tools.local/full-audit-current'));OUT.mkdir(parents=True,exist_ok=True)
class Handler(SimpleHTTPRequestHandler):
 def translate_path(self,path):return super().translate_path('/public'+path if path.startswith(('/fonts/','/catalog/','/preview/')) else path)
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or shutil.which('google-chrome') or shutil.which('chromium') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
 try:
  page=browser.new_page(viewport={'width':1440,'height':1000});page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html');expect(page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible();seed_design_workspace(page)
  page.evaluate("""()=>{window.__qa.exportRows=[{ref:'PRIVATE',name:'Old tenant',company:'Client',status:'rascunho',date:'2026-12-01',valid_until:'2026-12-31',amount:123}];window.__auditDownloads=[];HTMLAnchorElement.prototype.click=function(){window.__auditDownloads.push(this.download);};}""")
  page.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click();page.get_by_role('button',name='Exportar CSV completo',exact=True).click();page.wait_for_function('window.__auditDownloads.length===1')
  page.evaluate("window.__qa.holdExport=true");page.get_by_role('button',name='Exportar CSV completo',exact=True).click();page.wait_for_function('!!window.__qa.finishExport');page.evaluate("window.__qa.changeProfile({organization_id:'org-new'})");page.wait_for_timeout(200);page.evaluate('window.__qa.finishExport()');page.wait_for_timeout(300)
  count=page.evaluate('window.__auditDownloads.length');mode='after';assert count==1,str(count)
  report={'scope':'real React; synthetic delayed RPC and organization switch','legitimateDownloads':1,'downloadsAfterSwitch':count-1,'expected':0,'mode':mode};(OUT/(mode+'-async-download.json')).write_text(json.dumps(report,indent=2),encoding='utf8');print(json.dumps(report))
  page=browser.new_page(viewport={'width':1440,'height':1000});page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html');expect(page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible();seed_design_workspace(page)
  page.evaluate("""()=>{const q=window.__qa,b=q.workspaceBudgets[0];b.items=[{id:'00000000-0000-4000-8000-000000000011',code:'BASE',description:'Required base',quantity:1,unit_cost:100,margin:0,discount:0},{id:'00000000-0000-4000-8000-000000000012',code:'OPT',description:'Excluded option',quantity:1,unit_cost:200,margin:0,discount:0}];b.include_tax=false;b.commercial_config={schema:1,markup:0,discount:0,sections:[],assignments:{},optionals:{'00000000-0000-4000-8000-000000000012':false},alternatives:[]};}""")
  page.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click();page.get_by_role('button',name='Abrir ORC-2026-0001',exact=True).click();page.get_by_role('navigation',name='Secções do orçamento').get_by_role('button',name='Artigos e serviços',exact=False).click()
  if page.get_by_role('button',name='Mostrar resumo',exact=True).count():page.get_by_role('button',name='Mostrar resumo',exact=True).click()
  before=page.locator('.quote-financial-total strong').inner_text();page.get_by_role('button',name='Mais ações de OPT',exact=True).click();page.get_by_role('menuitem',name='Duplicar linha OPT',exact=True).click();expect(page.locator('.qs-items-table tbody tr:not(.qs-group-row)')).to_have_count(3)
  after=page.locator('.quote-financial-total strong').inner_text();assert before==after,(before,after)
  expect(page.get_by_text('Não incluído no total',exact=True)).to_have_count(2)
  if page.get_by_role('button',name='Mostrar resumo',exact=True).count():page.get_by_role('button',name='Mostrar resumo',exact=True).click()
  page.screenshot(path=str(OUT/'after-optional-duplicate.png'),full_page=True)
  (OUT/'after-optional-duplicate.json').write_text(json.dumps({'before':before,'after':after,'optionalPreserved':True},ensure_ascii=False,indent=2),encoding='utf8')
  print('PASS optional line duplication preserves total and commercial exclusion')
  # The same editor accepts thousands of lines; reusable sets are capped at 500.
  page.get_by_role('button',name='Conjuntos de materiais',exact=True).click();page.get_by_placeholder('Nome do conjunto…').fill('Regression');expect(page.get_by_role('button',name='Guardar conjunto',exact=True)).to_be_enabled();page.get_by_role('dialog',name='Conjuntos de materiais',exact=True).get_by_role('button',name='Fechar',exact=True).click()
  page.evaluate("window.__qa.changeProfile({role:'collaborator',collaborator_type:'internal',platform_admin:false})")
  expect(page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible()
  sidebar=page.locator('aside.tercis-sidebar')
  expect(sidebar.get_by_role('button',name='Relatórios',exact=True)).to_have_count(0)
  expect(sidebar.get_by_role('button',name='Clientes',exact=True)).to_have_count(0)
  expect(sidebar.get_by_role('button',name='Equipa',exact=True)).to_be_visible()
  sidebar.get_by_role('button',name='Orçamentos',exact=True).click()
  expect(page.get_by_role('button',name='Novo orçamento',exact=True)).to_be_visible()
  for width in [390,768,1440]:
   page.set_viewport_size({'width':width,'height':1000})
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
   page.screenshot(path=str(OUT/f'collaborator-{width}.png'),full_page=True)
  print('PASS collaborator navigation, creation action and responsive quotation list')
 finally:browser.close();server.shutdown()
