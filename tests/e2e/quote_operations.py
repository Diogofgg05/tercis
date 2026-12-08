"""Commercial operations on real components, isolated transport and identities."""
import json,os,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect
from design_fixtures import seed_design_workspace

def main():
 class Handler(SimpleHTTPRequestHandler):
  def translate_path(self,path):return super().translate_path('/public'+path if path.startswith(('/fonts/','/catalog/','/preview/')) else path)
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 out=Path('output/design-review/quote-operations');out.mkdir(parents=True,exist_ok=True)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  try:
   page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce');errors=[];page.on('pageerror',lambda e:errors.append(str(e)));audits=[]
   page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html');expect(page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible();seed_design_workspace(page)
   def navigate():page.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click()
   navigate();page.get_by_placeholder('Pesquisar referência, nome, cliente…').fill('Automação')
   page.get_by_role('button',name='A aprovar',exact=True).click()
   expect(page.locator('.quotes-results-heading')).to_contain_text('1 orçamento')
   page.locator('.quotes-presets>summary').click();page.get_by_role('textbox',name='Nome do filtro guardado',exact=True).fill('Aprovação industrial');page.get_by_role('button',name='Guardar filtros atuais',exact=True).click()
   expect(page.get_by_role('status').filter(has_text='Filtros guardados')).to_be_visible();page.locator('.quotes-presets>summary').click()
   page.get_by_role('button',name='Cartões',exact=True).click()
   page.reload();expect(page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible();seed_design_workspace(page);navigate()
   expect(page.get_by_placeholder('Pesquisar referência, nome, cliente…')).to_have_value('Automação')
   expect(page.get_by_role('button',name='Cartões',exact=True)).to_have_attribute('aria-pressed','true')
   page.get_by_role('button',name='Limpar filtros',exact=True).click();page.locator('.quotes-presets>summary').click();page.get_by_role('button',name='Aprovação industrial',exact=True).click();page.locator('.quotes-presets>summary').click()
   expect(page.get_by_placeholder('Pesquisar referência, nome, cliente…')).to_have_value('Automação')
   page.locator('.quote-metric-criteria>summary').click();expect(page.locator('.quote-metric-criteria')).to_contain_text('independentemente da página carregada')
   page.get_by_role('button',name='Automação da linha de produção',exact=True).first.click();expect(page.get_by_role('dialog')).to_have_attribute('data-presentation','drawer');page.keyboard.press('Escape')
   page.get_by_role('button',name='Limpar filtros',exact=True).click();page.get_by_role('button',name='Tabela',exact=True).click()
   page.screenshot(path=str(out/'criteria-1440.png'),full_page=True)
   page.locator('.quote-metric-criteria>summary').click()
   page.add_script_tag(path='.tools.local/accessibility/node_modules/axe-core/axe.min.js')
   for width,height in [(1920,1080),(1440,900),(1366,768),(1024,768),(768,1024),(430,932),(390,844),(360,800)]:
    page.set_viewport_size({'width':width,'height':height});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),width
    page.screenshot(path=str(out/f'operations-{width}.png'),full_page=True)
    violations=page.evaluate("async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return r.violations}");audits.append({'width':width,'violations':violations})
   page.evaluate("window.__qa.changeProfile({id:'another-user',full_name:'Another user'})")
   expect(page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible();page.set_viewport_size({'width':1440,'height':900});navigate()
   expect(page.get_by_placeholder('Pesquisar referência, nome, cliente…')).to_have_value('');page.locator('.quotes-presets>summary').click();expect(page.get_by_role('button',name='Aprovação industrial',exact=True)).to_have_count(0)
   (out/'results.json').write_text(json.dumps({'preferenceRestore':True,'namedFilterApply':True,'identityIsolation':True,'drawer':True,'audits':audits,'browserErrors':errors},ensure_ascii=False,indent=2),encoding='utf8')
   assert not errors,errors;assert not [r for r in audits if r['violations']],[(r['width'],[v['id'] for v in r['violations']]) for r in audits if r['violations']]
   print('PASS: saved/scoped filters, view persistence, drawer, eight viewports and axe')
  finally:browser.close();server.shutdown();server.server_close()

if __name__=='__main__':main()
