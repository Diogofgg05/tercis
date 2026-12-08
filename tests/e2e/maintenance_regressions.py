"""Customer IDs, inactive history, final unit prices and complete client history."""
import os,shutil,threading
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect

def main():
 class Handler(SimpleHTTPRequestHandler):
  def translate_path(self,path):
   return super().translate_path('/public'+path if path.startswith('/catalog/') else path)
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
 threading.Thread(target=server.serve_forever,daemon=True).start()
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or shutil.which('chromium') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  try:
   page=browser.new_page(viewport={'width':1440,'height':1000},reduced_motion='reduce')
   errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
   page.goto('http://127.0.0.1:'+str(server.server_port)+'/.tools.local/phase30/index.html')
   page.get_by_role('heading',name='Visão geral',exact=True).wait_for()
   page.evaluate("""()=>{
    const q=window.__qa;q.companies=[{id:'acme',name:'ACME',active:true},{id:'acme-north',name:'ACME Norte',active:true},{id:'inactive',name:'Cliente inativo',active:false}];
    q.workspaceBudgets=q.companies.map((company,i)=>({id:'maintenance-'+i,ref:'MAINT-'+i,name:i===1?'Assunto ACME':'Manutenção '+i,organization_id:'org-a',company_id:company.id,company,created_by:'00000000-0000-4000-8000-000000000001',assigned_to:null,status:'rascunho',version:1,date:'2026-11-28',valid_until:'2026-12-28',created_at:'2026-11-28T12:00:00Z',include_tax:false,tax_rate:23,panels:[],commercial_document:{},items:[{id:'line-'+i,code:'P',description:'Produto com desconto',quantity:1,unit_cost:100,margin:30,discount:10}]}));
    q.workspaceBudgets.forEach(b=>q.versions[b.id]=1);
    q.changeProfile({full_name:'Maintenance regression'});
   }""")
   sidebar=page.locator('aside.tercis-sidebar')
   sidebar.get_by_role('button',name='Orçamentos',exact=True).click()
   rows=page.locator('.quotes-desktop-list tbody tr');expect(rows).to_have_count(3)
   page.get_by_role('button',name='Filtros e ordenação',exact=True).click()
   customer=page.get_by_label('Filtrar por cliente',exact=True)
   customer.select_option('inactive');expect(rows).to_have_count(1);expect(rows).to_contain_text('MAINT-2')
   customer.select_option('')
   page.get_by_role('button',name='Abrir MAINT-0',exact=True).click()
   page.locator('.quote-editor-tabs button').nth(1).click()
   line=page.locator('.quote-items-scroll tbody tr').first
   expect(line.locator('[data-label="Unitário"]')).to_contain_text('117,00')
   expect(line.locator('[data-label="Total"]')).to_contain_text('117,00')
   page.get_by_role('button',name='Voltar',exact=True).click()
   sidebar.get_by_role('button',name='Clientes',exact=True).click()
   page.get_by_role('button',name='Histórico comercial de ACME',exact=True).click()
   page.get_by_role('button',name='Consultar orçamentos do cliente',exact=False).click()
   expect(rows).to_have_count(1);expect(rows).to_contain_text('MAINT-0')
   page.get_by_role('button',name='Filtros e ordenação',exact=True).click()
   expect(customer).to_have_value('acme')
   expect(page.get_by_placeholder('Pesquisar referência, nome, cliente…')).to_have_value('')
   sidebar.get_by_role('button',name='Catálogo',exact=True).click()
   page.get_by_role('button',name='Biblioteca de fabricantes',exact=True).click()
   library=page.get_by_role('dialog',name='Biblioteca de fabricantes',exact=True)
   library.get_by_label('Filtrar fotografias da biblioteca',exact=True).select_option('family')
   expect(library.get_by_text('494 resultados',exact=False)).to_be_visible()
   expect(library.locator('.product-photo-family-label')).to_have_count(20)
   page.wait_for_function("Array.from(document.querySelectorAll('.manufacturer-library-grid img')).every(image=>image.complete&&image.naturalWidth>0)")
   page.screenshot(path='.tools.local/labelled-family-photos.png',full_page=True)
   page.set_viewport_size({'width':390,'height':844})
   field=library.get_by_role('searchbox',name='Pesquisar biblioteca de fabricantes',exact=True)
   field.focus()
   metrics=field.evaluate("element=>({focus:getComputedStyle(element).outlineWidth,font:getComputedStyle(element).fontSize,height:element.getBoundingClientRect().height})")
   assert metrics['focus']=='3px' and metrics['font']=='16px' and metrics['height']>=44,metrics
   assert library.get_by_role('button',name='Fechar',exact=True).bounding_box()['height']>=44
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
   page.screenshot(path='.tools.local/family-library-mobile-accessibility.png',full_page=True)
   page.set_viewport_size({'width':1440,'height':1000})
   library.get_by_role('button',name='Fechar',exact=True).click()
   # A lower server page cap and >500 published quotes must remain searchable.
   page.evaluate("""()=>{
    const q=window.__qa;q.clientPageSize=37;
    q.clientFeed=Array.from({length:607},(_,i)=>({id:'published-'+String(i).padStart(3,'0'),ref:'PUB-'+i,name:'Proposta publicada '+i,company_id:'acme',company:{id:'acme',name:'ACME'},status:'enviado',version:1,date:'2026-11-28',valid_until:'2026-12-28',created_at:'2026-11-28T12:00:00Z',include_tax:false,tax_rate:23,can_respond:false,panels:[],commercial_document:{},items:[{id:'public-line-'+i,description:'Artigo público',quantity:1,unit_price:117}]}));
    q.changeProfile({id:'client',role:'client',collaborator_type:'client',company_id:'acme'});
   }""")
   page.wait_for_function("document.querySelector('main')?.dataset.view==='dashboard'")
   sidebar.get_by_role('button',name='Orçamentos',exact=True).click()
   search=page.get_by_placeholder('Pesquisar referência, nome, cliente…');search.fill('Proposta publicada 0')
   expect(rows).to_have_count(1);expect(rows).to_contain_text('PUB-0')
   page.get_by_role('button',name='Abrir PUB-0',exact=True).click()
   expect(page.get_by_role('heading',name='Proposta publicada 0',exact=True)).to_be_visible()
   assert not errors,errors
   print('PASS: exact customer shortcut, inactive historical filter, discounted unit price and quote beyond 500')
  finally:browser.close();server.shutdown();server.server_close()

if __name__=='__main__':main()
