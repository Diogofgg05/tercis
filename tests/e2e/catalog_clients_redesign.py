"""All manufacturers, gallery/list controls and active/inactive customer directory."""
import json,os,shutil
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright,expect

def main():
 class Handler(SimpleHTTPRequestHandler):
  def log_message(self,*args):pass
  def translate_path(self,path):
   if path.startswith('/catalog/'):return str(Path('public/catalog')/path.removeprefix('/catalog/'))
   return super().translate_path(path)
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(Path.cwd())))
 Thread(target=server.serve_forever,daemon=True).start()
 records=[]
 for filename in ['reference-details','additional-components','abb-expanded-components']:
  rows=json.loads(Path('data/'+filename+'.json').read_text(encoding='utf8'))
  records+=rows[:60] if filename=='abb-expanded-components' else rows
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or shutil.which('chromium'),headless=True)
  try:
   page=browser.new_page(viewport={'width':1440,'height':1000});errors=[]
   page.on('pageerror',lambda error:errors.append(str(error)))
   page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html')
   page.get_by_role('heading',name='Visão geral',exact=True).wait_for()
   page.evaluate("""rows=>{
    window.__qa.catalogItems=rows.map((row,i)=>({...row,id:'part-'+String(i).padStart(4,'0'),unit_cost:0,price_pending:true}));
    window.__qa.companies=Array.from({length:30},(_,i)=>({id:'client-'+String(i).padStart(3,'0'),name:'Cliente '+String(i).padStart(2,'0'),active:i%10!==0,tax_id:String(500000000+i),email:'client'+i+'@example.test',phone:'+351234000'+String(i).padStart(3,'0'),city:'Aveiro',sector:'Indústria'}));
    window.__qa.changeProfile({full_name:'All brands test'});
   }""",records)
   page.locator('aside.tercis-sidebar').get_by_role('button',name='Catálogo',exact=True).click()
   gallery=page.locator('.catalog-gallery')
   expect(gallery.locator('article')).to_have_count(20)
   brands=gallery.locator('article>div:first-child>.tercis-badge').all_text_contents()
   assert len(set(brands))==12,brands
   page.screenshot(path='.tools.local/catalog-all-brands.png',full_page=True)
   page.get_by_role('button',name='Siemens',exact=True).click()
   expect(gallery.locator('article')).to_have_count(2)
   page.get_by_role('button',name='Limpar filtros',exact=True).click()
   expect(gallery.locator('article')).to_have_count(20)
   page.get_by_label('Ordenar catálogo',exact=True).select_option('code')
   expect(gallery.locator('article')).to_have_count(20)
   expect(gallery.locator('article>div:first-child>.tercis-badge').first).to_have_text('ABB')
   page.get_by_label('Ordenar catálogo',exact=True).select_option('balanced')
   page.get_by_role('button',name='Lista de componentes',exact=True).click()
   expect(page.locator('table')).to_be_visible()
   page.get_by_role('button',name='Galeria de componentes',exact=True).click()
   expect(gallery).to_be_visible()
   page.get_by_role('button',name='Biblioteca de fabricantes',exact=True).click()
   library=page.get_by_role('dialog',name='Biblioteca de fabricantes',exact=True)
   expect(library.locator('.manufacturer-library-grid article')).to_have_count(20)
   visible_brands=library.locator('.manufacturer-library-grid article small').all_text_contents()
   assert len({text.split(' · ')[0] for text in visible_brands})==12
   library.get_by_role('button',name='Ver componentes em falta',exact=True).click()
   expect(library.get_by_role('button',name='Registar 500 componentes',exact=True)).to_be_visible()
   library.get_by_role('button',name='Cancelar lote',exact=True).click()
   library.get_by_role('button',name='Fechar',exact=True).click()
   for width in [390,320]:
    page.set_viewport_size({'width':width,'height':844})
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    page.screenshot(path=f'.tools.local/catalog-gallery-{width}.png',full_page=True)
   page.set_viewport_size({'width':1440,'height':1000})
   page.locator('aside.tercis-sidebar').get_by_role('button',name='Clientes',exact=True).click()
   cards=page.locator('.client-directory-card')
   expect(cards).to_have_count(25)
   expect(cards.first).to_contain_text('Inativo')
   page.screenshot(path='.tools.local/clients-directory-redesign.png',full_page=True)
   page.get_by_role('searchbox',name='Pesquisar clientes',exact=True).fill('500000000')
   expect(cards).to_have_count(1)
   page.get_by_label('Estado dos clientes',exact=True).select_option('active')
   expect(page.get_by_text('Nenhum cliente para estes filtros',exact=True)).to_be_visible()
   page.get_by_label('Estado dos clientes',exact=True).select_option('inactive')
   expect(cards).to_have_count(1)
   cards.get_by_role('button',name='Histórico comercial de Cliente 00',exact=True).click()
   expect(page.locator('.company-quick-actions')).to_be_visible()
   page.keyboard.press('Escape')
   page.set_viewport_size({'width':390,'height':844})
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
   page.screenshot(path='.tools.local/clients-directory-390.png',full_page=True)
   assert not errors,errors
  finally:browser.close();server.shutdown();server.server_close()
 print('PASS: 12 manufacturers on first gallery/library page, brand filters, code ordering, view switching, completion batches, all/active/inactive customers, NIF lookup, history and mobile layouts')

if __name__=='__main__':main()
