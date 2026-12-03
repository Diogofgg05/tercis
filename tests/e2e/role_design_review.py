"""Admin and client layouts with synthetic roles/data, never hosted sessions."""
import json,os,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect
from tercis_ui_system import VIEWPORTS

def main():
 class Handler(SimpleHTTPRequestHandler):
  def translate_path(self,path):return super().translate_path('/public'+path if path.startswith(('/fonts/','/preview/','/catalog/')) else path)
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 out=Path('output/design-review/global-system-roles');out.mkdir(parents=True,exist_ok=True)
 audits=[];errors=[]
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  try:
   page=browser.new_page(reduced_motion='reduce');page.on('pageerror',lambda error:errors.append(str(error)))
   page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html')
   expect(page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible()
   page.add_script_tag(path='.tools.local/accessibility/node_modules/axe-core/axe.min.js')
   def capture(name):
    for width,height in VIEWPORTS:
     page.set_viewport_size({'width':width,'height':height});page.evaluate('async()=>await document.fonts.ready')
     assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(name,width,'overflow')
     audit=page.evaluate("async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return r.violations}")
     audits.append({'state':name,'width':width,'violations':audit})
     page.screenshot(path=str(out/f'{name}-{width}.png'),full_page=True)
   page.evaluate("window.__qa.platformData={total:0,items:[]};window.__qa.changeProfile({platform_admin:true})")
   expect(page.get_by_role('heading',name='A tua plataforma',exact=True)).to_be_visible()
   for section,label in [('summary','Resumo'),('companies','Empresas'),('users','Utilizadores'),('budgets','Orçamentos'),('catalog','Catálogo'),('activity','Atividade'),('services','Serviços')]:
    page.get_by_role('navigation',name='Páginas da administração').get_by_role('button',name=label,exact=True).click()
    capture('admin-'+section)
   page.set_viewport_size({'width':1440,'height':900})
   page.evaluate("""()=>{const q=window.__qa;q.versions.published=4;q.clientFeed=[{id:'published',ref:'PUBLIC-1',name:'Proposta publicada de teste',status:'enviado',version:4,company_id:'customer',company:{id:'customer',name:'Cliente de teste'},organization_id:'org-a',can_respond:true,date:'2026-12-03',valid_until:'2027-12-03',tax_rate:23,include_tax:false,items:[{id:'public-item',code:'REF-1',description:'Produto publicado',quantity:1,unit_price:1200}]}];q.changeProfile({platform_admin:false,id:'client-person',role:'client',collaborator_type:'client',company_id:'customer'});} """)
   expect(page.locator('main[data-view=dashboard]')).to_be_visible()
   page.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click()
   expect(page.get_by_role('button',name='Proposta publicada de teste',exact=True)).to_be_visible()
   capture('client-list')
   page.set_viewport_size({'width':1440,'height':900})
   page.get_by_role('button',name='Proposta publicada de teste',exact=True).click()
   expect(page.get_by_role('dialog',name='Orçamento PUBLIC-1',exact=True)).to_be_visible()
   capture('client-detail')
   (out/'results.json').write_text(json.dumps({'screens':audits,'browserErrors':errors,'scope':'Synthetic admin and client roles; no hosted authorization verification.'},ensure_ascii=False,indent=2),encoding='utf8')
   assert not errors,errors
   assert not [r for r in audits if r['violations']],[(r['state'],r['width'],[v['id'] for v in r['violations']]) for r in audits if r['violations']]
   print('PASS: seven admin sections and client list/detail at eight viewports')
  finally:browser.close();server.shutdown();server.server_close()

if __name__=='__main__':main()
