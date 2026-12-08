"""Large real editor: bounded DOM, cross-page selection and full save payload."""
import json,os,threading,time
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect
from design_fixtures import seed_design_workspace

def main():
 class Handler(SimpleHTTPRequestHandler):
  def translate_path(self,path):return super().translate_path('/public'+path if path.startswith(('/fonts/','/catalog/','/preview/')) else path)
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 out=Path('output/design-review/industrial-scale');out.mkdir(parents=True,exist_ok=True)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  try:
   page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce');errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html');expect(page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible();seed_design_workspace(page)
   page.evaluate("""()=>{const q=window.__qa;q.workspaceBudgets[0].items=Array.from({length:5000},(_,i)=>({id:crypto.randomUUID(),code:'IND-'+i,description:'Industrial line '+i,quantity:1,unit_cost:12.3456,margin:30,discount:5}));q.workspaceBudgets[0].commercial_config={schema:1,markup:10,discount:5,sections:[],assignments:{},optionals:{},alternatives:[]};q.changeProfile({full_name:'Industrial QA'});} """)
   page.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click()
   page.get_by_role('button',name='Abrir ORC-2026-0001',exact=True).click()
   started=time.perf_counter();page.get_by_role('navigation',name='Secções do orçamento').get_by_role('button',name='Artigos e serviços',exact=False).click()
   rows=page.locator('.qs-items-table tbody tr:not(.qs-group-row)');expect(rows).to_have_count(100)
   ready_ms=(time.perf_counter()-started)*1000
   page.get_by_role('checkbox',name='Selecionar linha IND-0',exact=True).check()
   page.get_by_role('button',name='Página seguinte',exact=True).click();expect(page.get_by_role('checkbox',name='Selecionar linha IND-100',exact=True)).to_be_visible()
   page.get_by_role('checkbox',name='Selecionar linha IND-100',exact=True).check()
   expect(page.get_by_label('Edição em conjunto')).to_contain_text('2 selecionadas')
   query=page.get_by_role('searchbox',name='Pesquisar dentro da proposta',exact=True);started=time.perf_counter();query.fill('IND-4999');expect(rows).to_have_count(1)
   search_ms=(time.perf_counter()-started)*1000
   query.fill('');expect(rows).to_have_count(100)
   page.get_by_role('checkbox',name='Selecionar todas as linhas do filtro',exact=True).check()
   expect(page.get_by_label('Edição em conjunto')).to_contain_text('5000 selecionadas')
   page.get_by_role('spinbutton',name='Desconto da seleção (%)',exact=True).fill('5.1234');page.get_by_role('button',name='Aplicar',exact=True).click()
   page.keyboard.press('Control+s');page.wait_for_function('window.__qa.saves.at(-1)?.p_items.length===5000&&window.__qa.saves.at(-1).p_items.every(i=>i.discount===5.1234)',timeout=30000)
   for width in [1440,390]:
    page.set_viewport_size({'width':width,'height':900});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1');page.screenshot(path=str(out/f'editor-{width}.png'))
   assert not errors,errors
   (out/'results.json').write_text(json.dumps({'items':5000,'mountedRows':100,'openItemsMs':ready_ms,'searchMs':search_ms,'crossPageSelection':True,'savedItems':5000,'browserErrors':errors,'globalComposition':True,'scope':'Real UI with independent global terms; synthetic transport. Local timing, not a production SLA.'},indent=2),encoding='utf8')
   print('PASS: 5000 items, 100 mounted rows, cross-page selection, full bulk update/save')
  finally:browser.close();server.shutdown();server.server_close()

if __name__=='__main__':main()
