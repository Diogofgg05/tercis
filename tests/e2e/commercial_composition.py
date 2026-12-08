"""Real composition editor and public PDF, synthetic transport; SQL separately."""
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
 out=Path('output/design-review/commercial-composition');out.mkdir(parents=True,exist_ok=True)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  try:
   page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce');errors=[];page.on('pageerror',lambda e:errors.append(str(e)));audits=[]
   page.context.add_init_script('window.print=()=>{}')
   page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html');expect(page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible();seed_design_workspace(page)
   page.evaluate("""()=>{const q=window.__qa;q.workspaceBudgets[0].items=[100,50,30,40].map((cost,i)=>({id:crypto.randomUUID(),code:['BASE','OPT','ALT-A','ALT-B'][i],description:'Commercial component '+i,quantity:i===1?2:1,unit_cost:cost,margin:i===0?20:0,discount:i===0?10:0,notes:'PRIVATE-COST'}));q.changeProfile({full_name:'Composition QA'});} """)
   page.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click();page.get_by_role('button',name='Abrir ORC-2026-0001',exact=True).click()
   page.get_by_role('navigation',name='Secções do orçamento').get_by_role('button',name='Composição comercial',exact=True).click()
   def choose(name,option):
    page.get_by_role('combobox',name=name,exact=True).click();page.locator('[data-tercis-select-popup]').get_by_role('option',name=option,exact=True).click()
   def section(name,kind='Secção comercial',parent=None):
    page.get_by_role('textbox',name='Nome da secção comercial',exact=True).fill(name);choose('Tipo de secção',kind)
    if parent:choose('Secção principal',parent)
    page.get_by_role('button',name='Criar secção',exact=True).click();expect(page.locator('.qs-commercial-sections article').filter(has=page.get_by_text(name,exact=True))).to_be_visible()
   section('Instalação','Suborçamento');section('Opção A',parent='Instalação');section('Opção B',parent='Instalação')
   def assign(codes,section):
    for code in codes:page.get_by_role('checkbox',name='Classificar '+code,exact=True).check()
    choose('Atribuir seleção a secção',section)
    for code in codes:page.get_by_role('checkbox',name='Classificar '+code,exact=True).uncheck()
   assign(['BASE','OPT'],'Instalação');assign(['ALT-A'],'Opção A');assign(['ALT-B'],'Opção B')
   page.locator('.qs-commercial tbody tr').filter(has_text='OPT').get_by_role('button',name='Opcional',exact=True).click()
   page.get_by_role('textbox',name='Nome da alternativa',exact=True).fill('Controlo');page.get_by_role('checkbox',name='Opção A',exact=True).check();page.get_by_role('checkbox',name='Opção B',exact=True).check();page.get_by_role('button',name='Criar alternativa',exact=True).click()
   page.get_by_role('spinbutton',name='Acréscimo global (%)',exact=True).fill('10');page.get_by_role('spinbutton',name='Desconto global (%)',exact=True).fill('5')
   expect(page.locator('.qs-commercial>.quote-card-heading')).to_contain_text('144,21')
   page.keyboard.press('Control+s');page.wait_for_function('window.__qa.saves.at(-1)?.p_budget.commercial_config?.discount===5')
   assert page.evaluate('window.__qa.saves.at(-1).p_items[0].margin===20&&window.__qa.saves.at(-1).p_items[0].discount===10')
   choose('Opção de Controlo','Opção B');expect(page.locator('.qs-commercial>.quote-card-heading')).to_contain_text('154,66');choose('Opção de Controlo','Opção A')
   page.get_by_role('checkbox',name='Incluir opcional OPT',exact=True).check();expect(page.locator('.qs-commercial>.quote-card-heading')).to_contain_text('248,71');page.get_by_role('checkbox',name='Incluir opcional OPT',exact=True).uncheck()
   page.add_script_tag(path='.tools.local/accessibility/node_modules/axe-core/axe.min.js')
   for width,height in [(1920,1080),(1440,900),(1366,768),(1024,768),(768,1024),(430,932),(390,844),(360,800)]:
    page.set_viewport_size({'width':width,'height':height});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),width
    page.screenshot(path=str(out/f'composition-{width}.png'),full_page=True)
    violations=page.evaluate("async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return r.violations}");audits.append({'width':width,'violations':violations})
   page.set_viewport_size({'width':1440,'height':900});page.get_by_role('button',name='Mais ações de ORC-CONFIRMED',exact=True).click()
   with page.expect_popup() as opened:page.get_by_role('menuitem',name='Exportar PDF ORC-CONFIRMED',exact=True).click()
   document=opened.value;document.wait_for_load_state();body=document.locator('body').inner_text();assert '177,38' in body and 'não incluído no total' in body and 'PRIVATE' not in body;document.pdf(path=str(out/'commercial.pdf'));document.close()
   (out/'results.json').write_text(json.dumps({'subquoteConsolidation':True,'optionalSelection':True,'alternativeSelection':True,'globalTermsPreservedLineTerms':True,'publicPdfMatches':True,'audits':audits,'browserErrors':errors},ensure_ascii=False,indent=2),encoding='utf8')
   assert not errors,errors;assert not [r for r in audits if r['violations']],[(r['width'],[v['id'] for v in r['violations']]) for r in audits if r['violations']]
   print('PASS: subquotes, commercial sections, optionals, alternatives, independent global terms and public PDF at eight viewports')
  finally:browser.close();server.shutdown();server.server_close()

if __name__=='__main__':main()
