"""Real local components: quiet refresh, tenant change, featured document and chart drill-down."""
import json,os,re,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect

def seed(page):
 page.evaluate("""()=>{
 const q=window.__qa,company={id:'design-client',name:'Cliente de revisão',active:true};q.companies=[company];
 const document={id:'design-local',ref:'LOCAL-1',name:'Proposta de revisão local',status:'rascunho',version:1,organization_id:'org-a',company_id:company.id,company,created_by:'00000000-0000-4000-8000-000000000001',date:'2026-11-28',valid_until:'2026-12-28',created_at:'2026-11-28T12:00:00Z',include_tax:true,tax_rate:23,panels:[],commercial_document:{issuer_name:'Emitente',issuer_tax_id:'PT500000001',issuer_address:'Aveiro',payment_terms:'30 dias'},items:[{id:'local-line',code:'LOCAL',description:'Equipamento',quantity:1,unit_cost:100,margin:0,discount:0}]};
 q.workspaceBudgets=[document];q.versions[document.id]=1;
 q.dashboardSummary={quote_count:1,pending_count:1,approved_count:0,client_count:1,companies_count:1,quote_volume:123,approval_count:0,expiring_count:0,by_status:{rascunho:1},recent:[{...document,amount:123}]};q.changeProfile({full_name:'Revisão local'});
 }""")

def main():
 class Handler(SimpleHTTPRequestHandler):
  def translate_path(self,path):return super().translate_path('/public'+path if path.startswith('/catalog/') else path)
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  try:
   page=browser.new_page(viewport={'width':1440,'height':1000},reduced_motion='no-preference');errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   url=f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html';page.goto(url)
   page.get_by_role('heading',name='Visão geral',exact=True).wait_for();seed(page)
   metrics=page.locator('.overview-metrics');expect(metrics).to_contain_text('123,00')
   page.evaluate("window.__qa.holdDashboard=true;window.__qa.dashboardSummary={...window.__qa.dashboardSummary,quote_volume:246,recent:window.__qa.dashboardSummary.recent.map(row=>({...row,amount:246}))};window.__qa.workspaceBudgets[0].items[0].quantity=2")
   page.evaluate("window.dispatchEvent(new Event('focus'))");page.wait_for_function('window.__qa.dashboardResolvers?.length>0')
   expect(metrics).to_contain_text('123,00');expect(page.get_by_role('button',name='Proposta de revisão local',exact=False)).to_be_visible()
   page.evaluate('window.__qa.dashboardResolvers.splice(0).forEach(resolve=>resolve());window.__qa.holdDashboard=false');expect(metrics).to_contain_text('246,00')
   page.evaluate('window.__qa.failDashboard=true');page.evaluate("window.dispatchEvent(new Event('focus'))")
   expect(page.get_by_role('alert')).to_contain_text('Não foi possível carregar');expect(metrics).not_to_contain_text('246,00')
   page.evaluate('window.__qa.failDashboard=false');page.get_by_role('button',name='Tentar novamente',exact=True).click();expect(metrics).to_contain_text('246,00')
   # A different identity must never render the previous identity's confirmed summary.
   page.evaluate("window.__qa.holdDashboard=true;window.__qa.workspaceBudgets=[];window.__qa.companies=[];window.__qa.dashboardSummary={quote_count:0,pending_count:0,approved_count:0,client_count:0,companies_count:0,quote_volume:0,approval_count:0,expiring_count:0,by_status:{},recent:[]};window.__qa.changeProfile({id:'other-actor',organization_id:'org-b'});")
   expect(metrics).not_to_contain_text('246,00');expect(page.get_by_role('button',name='Proposta de revisão local',exact=False)).to_have_count(0)
   page.reload();page.get_by_role('heading',name='Visão geral',exact=True).wait_for();seed(page)
   page.set_viewport_size({'width':390,'height':844});paper=page.get_by_role('button',name='Abrir documento em destaque LOCAL-1',exact=True);expect(paper).to_be_visible()
   a=paper.bounding_box();b=page.get_by_role('button',name='Novo orçamento',exact=True).bounding_box()
   assert a['x']>=0 and a['x']+a['width']<=390,(a,'cropped financial preview')
   assert a['x']>=b['x']+b['width'] or a['y']>=b['y']+b['height'],(a,b,'overlapping actions')
   paper.click();expect(page.get_by_role('heading',name='Editar orçamento',exact=True)).to_be_visible();expect(page.get_by_label('Número do orçamento',exact=True)).to_have_value('LOCAL-1')
   page.get_by_role('button',name='Voltar',exact=True).click();page.set_viewport_size({'width':1440,'height':1000})
   product=json.loads(Path('data/reference-details.json').read_text(encoding='utf8'))[0]
   page.evaluate("item=>{window.__qa.catalogItems=[{...item,id:'design-product',supplier:'Fornecedor de revisão',is_custom:true,unit_cost:25,price_pending:false,price_updated_at:'2026-11-28T12:00:00Z'}];}",product)
   sidebar=page.locator('aside.tercis-sidebar');sidebar.get_by_role('button',name='Catálogo',exact=True).click()
   advanced=page.get_by_role('button',name='Fornecedor e custo',exact=False);expect(advanced).to_have_attribute('aria-expanded','false');advanced.click()
   supplier=page.get_by_role('searchbox',name='Filtrar por fornecedor',exact=True);supplier.fill('Fornecedor de revisão');advanced.click();advanced.click();expect(supplier).to_have_value('Fornecedor de revisão')
   page.get_by_role('button',name='Ver informação de '+(product.get('reference') or product['code']),exact=True).click()
   detail=page.get_by_role('dialog');expect(detail).to_be_visible();expect(detail.get_by_role('img',name=re.compile('Fotografia verificada'))).to_be_visible()
   expect(detail.get_by_role('heading',name=product.get('reference') or product['code'],exact=True)).to_be_visible()
   detail.get_by_role('button',name='Fechar ficha',exact=True).click();page.get_by_role('button',name='Novo artigo',exact=True).click()
   page.get_by_role('dialog',name='Novo artigo',exact=True).get_by_role('button',name='Cancelar',exact=True).click()
   page.evaluate("window.__qa.reportRows=[{id:'design-local',ref:'LOCAL-1',name:'Proposta de revisão local',date:'2026-11-28',status:'rascunho',company_id:'design-client',company_name:'Cliente de revisão',amount:123}]")
   sidebar.get_by_role('button',name='Relatórios',exact=True).click()
   page.get_by_role('button',name=re.compile('Ver documentos de 2026-11')).click();expect(page.get_by_role('dialog',name='Documentos do relatório',exact=True)).to_contain_text('LOCAL-1')
   assert not errors,errors
   print('PASS: quiet confirmed refresh, failed refresh, tenant boundary, uncropped clickable mobile proposal, preserved filters, shared product detail and real chart drill-down')
  finally:browser.close();server.shutdown();server.server_close()

if __name__=='__main__':main()
