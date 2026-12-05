"""Production panel UI, synthetic transport; SQL suite validates real RLS separately."""
import json,os,threading,re
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect
from design_fixtures import seed_design_workspace

def main():
 class Handler(SimpleHTTPRequestHandler):
  def translate_path(self,path):return super().translate_path('/public'+path if path.startswith(('/fonts/','/catalog/','/preview/')) else path)
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 out=Path('output/design-review/panel-workspace');out.mkdir(parents=True,exist_ok=True)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  try:
   page=browser.new_page(viewport={'width':1440,'height':1000},reduced_motion='reduce');errors=[];page.on('pageerror',lambda e:errors.append(str(e)));audits=[]
   def dialog_capture(name):
    for width in [1440,390]:
     page.set_viewport_size({'width':width,'height':900});page.screenshot(path=str(out/f'{name}-{width}.png'),full_page=True);assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(name,width)
     clipped=page.locator('.attachment-file-actions button').evaluate_all('els=>els.filter(e=>{const b=e.getBoundingClientRect(),r=e.closest("li").getBoundingClientRect();return b.x<r.x-1||b.right>r.right+1}).length');assert clipped==0,(name,width,'clipped file actions')
     if not page.evaluate('Boolean(window.axe)'):page.add_script_tag(path=str(Path('.tools.local/accessibility/node_modules/axe-core/axe.min.js')))
     violations=page.evaluate("async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return r.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))}");assert not violations,(name,width,violations);audits.append({'view':name,'width':width,'violations':violations})
    page.set_viewport_size({'width':1440,'height':1000})
   page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html');expect(page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible();seed_design_workspace(page)
   page.evaluate("""()=>{
    const q=window.__qa,id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),b=q.workspaceBudgets[0];
    b.panels=[{id:id(2),name:'QGBT · Produção',serial_number:'SN-2026-001'},{id:id(7),name:'Distribuição auxiliar',serial_number:'SN-2026-002'}];
    b.items=[{id:id(10),code:'MAT-QA',reference:'S201-C16',brand:'ABB',description:'Proteção de potência',category:'Proteção',unit_cost:100,quantity:2,margin:20,discount:10},{id:id(11),code:'LAB-QA',description:'Mão de obra de montagem',unit_cost:10,quantity:3},{id:id(12),code:'PROG-QA',description:'Programação opcional',unit_cost:20,quantity:1},{id:id(13),code:'OUT-QA',description:'Transporte do projeto',unit_cost:100,quantity:1}];
    b.commercial_config={schema:1,markup:10,discount:5,sections:[],assignments:{},optionals:{[id(12)]:false},alternatives:[]};
    b.studio={schema:1,groups:[{id:id(3),name:'Materiais do QGBT',kind:'materials'},{id:id(4),name:'Montagem do QGBT',kind:'labour'},{id:id(5),name:'Programação do QGBT',kind:'programming'}],assignments:{[id(10)]:id(3),[id(11)]:id(4),[id(12)]:id(5)},panel_specs:{[id(2)]:{reference:'QG-01',type:'Distribuição industrial',quantity:3,width:600,height:800,depth:250,group_ids:[id(3),id(4),id(5)],zones:[{id:id(6),name:'Potência'}],item_zones:{[id(10)]:id(6)}}}};
    q.attachments=[{id:id(80),budget_id:b.id,file_name:'Esquema de comando.pdf',file_path:'org-a/'+b.id+'/scheme.pdf',mime_type:'application/pdf',size_bytes:1234,created_at:'2026-12-04T12:00:00Z',scan_status:'pending'},{id:id(81),budget_id:b.id,file_name:'Fotografia do armário.png',file_path:'org-a/'+b.id+'/photo.png',mime_type:'image/png',size_bytes:100,created_at:'2026-12-04T12:01:00Z',scan_status:'clean'}];
    q.materialSets=[{id:id(82),name:'Conjunto auxiliar QA',items:[{id:id(83),code:'SET-QA',description:'Consumível de quadro',quantity:1,unit_cost:2,margin:20,discount:0}]}];
    q.catalogItems=[{id:id(84),code:'ABB-QA',reference:'ABB-QA',brand:'ABB',description:'Componente de catálogo QA',category:'Comando',unit:'un',unit_cost:25,price_pending:false}];
   }""")
   page.get_by_role('button',name='Orçamentos',exact=True).click();page.get_by_role('button',name='Abrir ORC-2026-0001',exact=True).click();page.get_by_role('navigation',name='Secções do orçamento').get_by_role('button',name='Quadros elétricos',exact=True).click()
   expect(page.locator('.qs-panel-totals')).to_contain_text('257,07');expect(page.locator('.qs-panel-totals')).to_contain_text('230,00');expect(page.get_by_role('img',name=re.compile('Representação dimensional'))).to_be_visible()
   page.get_by_role('textbox',name='Referência do quadro',exact=True).fill('QG-PROD-01')
   page.get_by_role('textbox',name='Nome da zona',exact=True).fill('Comando');page.get_by_role('button',name='Criar zona',exact=True).click()
   page.get_by_role('combobox',name='Zona de LAB-QA',exact=True).click();page.locator('[data-tercis-select-popup]').get_by_role('option',name='Comando',exact=True).click()
   page.get_by_role('combobox',name='Zona dos artigos',exact=True).click();page.locator('[data-tercis-select-popup]').get_by_role('option',name='Comando',exact=True).click();expect(page.locator('.qs-panel-materials tbody tr')).to_have_count(1)
   page.get_by_role('combobox',name='Zona dos artigos',exact=True).click();page.locator('[data-tercis-select-popup]').get_by_role('option',name='Todas as zonas',exact=True).click();expect(page.locator('.qs-panel-materials tbody tr')).to_have_count(3)
   page.get_by_role('button',name='Mover QGBT · Produção depois',exact=True).click();page.get_by_role('button',name='Mover QGBT · Produção antes',exact=True).click()
   page.keyboard.press('Control+s');page.wait_for_function("window.__qa.saves.at(-1)?.p_budget.studio.panel_specs['00000000-0000-4000-8000-000000000002'].reference==='QG-PROD-01'")
   page.get_by_text('Fotografias e documentação privadas · 0',exact=True).click();page.get_by_role('button',name='Gerir anexos do quadro',exact=True).click()
   files=page.get_by_role('dialog',name='Anexos privados · QGBT · Produção',exact=True);expect(files).to_be_visible();files.get_by_role('button',name='Associar ao quadro',exact=True).first.click();expect(files.get_by_role('button',name='Associado ao quadro',exact=True)).to_have_count(1)
   dialog_capture('private-files')
   files.get_by_role('button',name=re.compile('Fechar')).first.click();page.keyboard.press('Control+s');page.wait_for_function("window.__qa.saves.at(-1)?.p_budget.studio.panel_specs['00000000-0000-4000-8000-000000000002'].attachment_ids?.length===1")
   page.get_by_role('button',name='Modelos de quadro',exact=True).click();models=page.get_by_role('dialog',name='Modelos de quadro',exact=True);models.get_by_role('textbox',name='Nome do modelo de quadro',exact=True).fill('QGBT reutilizável');models.get_by_role('button',name='Guardar modelo de quadro',exact=True).click();expect(models.get_by_text('QGBT reutilizável',exact=True)).to_be_visible();dialog_capture('panel-models');models.get_by_role('button',name='Fechar',exact=True).click()
   page.get_by_role('button',name='Duplicar configuração',exact=True).click();expect(page.locator('.quote-panel-card')).to_have_count(3);expect(page.locator('.qs-panel-totals')).to_contain_text('257,07');expect(page.get_by_role('textbox',name='Número de série do quadro 3',exact=True)).to_have_value('');page.keyboard.press('Control+s');page.wait_for_function('window.__qa.saves.at(-1)?.p_items.length===7')
   page.get_by_role('button',name='Configurar QGBT · Produção',exact=True).click()
   for width,height in [(1920,1080),(1440,900),(1366,768),(1024,768),(768,1024),(430,932),(390,844),(360,800)]:
    page.set_viewport_size({'width':width,'height':height});page.screenshot(path=str(out/f'panels-{width}.png'),full_page=True);assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),width
    fields=page.locator('.qs-panel-spec-body input').evaluate_all('els=>els.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})');assert all(f['w']>=100 and f['h']>=32 for f in fields),(width,fields)
    for i,a in enumerate(fields):
     for b in fields[i+1:]:assert not (a['x']<b['x']+b['w'] and a['x']+a['w']>b['x'] and a['y']<b['y']+b['h'] and a['y']+a['h']>b['y']),(width,a,b)
    axe=Path('.tools.local/accessibility/node_modules/axe-core/axe.min.js')
    if not page.evaluate('Boolean(window.axe)'):page.add_script_tag(path=str(axe))
    violations=page.evaluate("async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return r.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))}");assert not violations,(width,violations);audits.append({'width':width,'violations':violations})
   page.set_viewport_size({'width':1440,'height':1000});page.get_by_role('button',name='Adicionar do catálogo',exact=True).click();page.get_by_role('combobox',name='Componente do catálogo',exact=True).click();page.locator('[data-tercis-select-popup]').get_by_role('option').filter(has_text='Componente de catálogo QA').click();page.get_by_role('button',name='Adicionar',exact=True).click();expect(page.locator('.qs-panel-materials')).to_contain_text('ABB-QA');page.keyboard.press('Control+s');page.wait_for_function('window.__qa.saves.at(-1)?.p_items.length===8')
   page.get_by_role('button',name='Modelos de quadro',exact=True).click();models=page.get_by_role('dialog',name='Modelos de quadro',exact=True);models.get_by_role('button',name='Adicionar modelo',exact=True).click();confirm=page.get_by_role('dialog',name='Adicionar quadro do modelo?',exact=True);confirm.get_by_role('button',name='Adicionar quadro',exact=True).click();expect(page.locator('.quote-panel-card')).to_have_count(4);expect(page.locator('.qs-panel-materials')).to_contain_text('Custo por confirmar')
   page.get_by_role('button',name='Conjuntos de materiais',exact=True).click();sets=page.get_by_role('dialog',name='Conjuntos de materiais',exact=True);sets.get_by_role('button',name='Inserir',exact=True).click();expect(page.locator('.qs-panel-materials')).to_contain_text('SET-QA')
   page.evaluate("window.__qa.changeProfile({role:'collaborator',collaborator_type:'internal'})");expect(page.get_by_text('Custo incluído',exact=True)).to_have_count(0);page.evaluate("window.__qa.changeProfile({role:'company_admin'})")
   scale=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce');scale.on('pageerror',lambda e:errors.append(str(e)));scale.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html');expect(scale.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible();seed_design_workspace(scale)
   scale.evaluate("""()=>{const q=window.__qa,b=q.workspaceBudgets[0],p=crypto.randomUUID(),g=crypto.randomUUID();b.panels=[{id:p,name:'Quadro com 5000 artigos',serial_number:'SCALE'}];b.items=Array.from({length:5000},(_,i)=>({id:crypto.randomUUID(),code:'ROW-'+i,description:'Componente '+i,quantity:1,unit_cost:1,margin:20,discount:0}));b.commercial_config={schema:1,markup:10,discount:5,sections:[],assignments:{},optionals:{},alternatives:[]};b.studio={schema:1,groups:[{id:g,name:'Materiais de escala',kind:'materials'}],assignments:Object.fromEntries(b.items.map(i=>[i.id,g])),panel_specs:{[p]:{quantity:1,group_ids:[g]}}};}""")
   scale.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click();scale.get_by_role('button',name='Abrir ORC-2026-0001',exact=True).click();scale.get_by_role('navigation',name='Secções do orçamento').get_by_role('button',name='Quadros elétricos',exact=True).click();expect(scale.locator('.qs-panel-materials tbody tr')).to_have_count(100);expect(scale.locator('.qs-panel-totals')).to_contain_text(re.compile(r'6\s?250,00'))
   scale.get_by_role('textbox',name='Pesquisar artigos do quadro',exact=True).fill('ROW-4999');expect(scale.locator('.qs-panel-materials tbody tr')).to_have_count(1);expect(scale.locator('.qs-panel-materials')).to_contain_text('ROW-4999');scale.screenshot(path=str(out/'panels-5000.png'),full_page=True);scale.close()
   assert not errors,errors
   (out/'results.json').write_text(json.dumps({'scope':'Real production components with synthetic transport; hosted Auth/MFA not verified.','panelSubtotal':257.07,'panelCost':230,'quantityNotMultiplied':True,'privateAttachmentLinkSaved':True,'duplicateBomAndClearSerial':True,'templateSaveAndReuse':True,'catalogIntegration':True,'materialSetReuse':True,'categoryZoneFilter':True,'costPermissionRespected':True,'panel5000Items':True,'mountedRows':100,'audits':audits,'browserErrors':errors},indent=2),encoding='utf8')
   print('PASS industrial panels: costs, zones, private links, duplicate, models, catalog, material sets, 8 widths and axe')
  finally:browser.close();server.shutdown()
if __name__=='__main__':main()
