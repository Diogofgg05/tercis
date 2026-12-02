"""Production UI: views, scoped command search, draft notifications and item order."""
import json,os,re,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect
from design_fixtures import seed_design_workspace

def main():
 class Handler(SimpleHTTPRequestHandler):
  def translate_path(self,path):return super().translate_path('/public'+path if path.startswith(('/catalog/','/preview/','/fonts/')) else path)
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 out=Path('output/design-review')/os.environ.get('TERCIS_UI_PASS','tercis-ui-interactions');out.mkdir(parents=True,exist_ok=True)
 origin=f'http://127.0.0.1:{server.server_port}'
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  try:
   page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce');errors=[];page.on('pageerror',lambda e:errors.append(str(e)));audits=[]
   page.goto(origin+'/.tools.local/phase30/index.html');page.get_by_role('heading',name='Visão geral',exact=True).wait_for();seed_design_workspace(page)
   def audit(name):
    axe=Path('.tools.local/accessibility/node_modules/axe-core/axe.min.js')
    if not axe.exists():return
    if not page.evaluate('Boolean(window.axe)'):page.add_script_tag(path=str(axe))
    result=page.evaluate("async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return {violations:r.violations,incomplete:r.incomplete.map(v=>({id:v.id,nodes:v.nodes.length}))};}")
    audits.append({'state':name,**result})
   def capture(name):page.screenshot(path=str(out/(name+'.png')),full_page=True);audit(name)
   def nav(label):
    if page.viewport_size['width']<1024:page.get_by_role('button',name='Abrir navegação',exact=True).click()
    page.locator('aside.tercis-sidebar').get_by_role('button',name=label,exact=True).click()
   nav('Orçamentos');rows=page.locator('.quotes-desktop-list tbody tr');expect(rows).to_have_count(8)
   expect(page.locator('.quotes-status-tabs').get_by_role('button',name='Rascunhos',exact=True)).to_have_count(0)
   page.locator('.quotes-desktop-list').get_by_role('checkbox',name='Selecionar ORC-2026-0001',exact=True).check()
   expect(page.get_by_text('1 orçamento selecionado',exact=True)).to_be_visible()
   with page.expect_download() as downloaded:page.get_by_role('button',name='Exportar seleção',exact=True).click()
   csv=Path(downloaded.value.path()).read_text(encoding='utf-8-sig');assert 'ORC-2026-0001' in csv and 'ORC-2026-0002' not in csv
   page.get_by_role('button',name='Cartões',exact=True).click();expect(page.locator('.quotes-card-grid article')).to_have_count(8);capture('quote-cards-1440')
   page.get_by_role('button',name='Por estado',exact=True).click();expect(page.locator('.quotes-board article')).to_have_count(8);capture('quote-board-1440')
   page.get_by_role('button',name='Tabela',exact=True).click();page.get_by_role('button',name='Limpar seleção',exact=True).click()
   trigger=page.locator('.quotes-desktop-list').get_by_role('button',name='Mais ações de ORC-2026-0001',exact=True);trigger.focus();trigger.press('ArrowDown')
   expect(page.get_by_role('menuitem',name='Consultar ORC-2026-0001',exact=True)).to_be_focused();page.keyboard.press('End');expect(page.get_by_role('menuitem',name='Eliminar ORC-2026-0001',exact=True)).to_be_focused();page.keyboard.press('Escape');expect(trigger).to_be_focused()
   name=page.get_by_role('button',name='Quadro geral de baixa tensão',exact=True);name.click();drawer=page.get_by_role('dialog',name='Orçamento ORC-2026-0001',exact=True);expect(drawer).to_be_visible();assert drawer.locator('xpath=..').get_attribute('class').find('is-drawer')>=0;capture('quote-drawer-1440');drawer.get_by_role('button',name='Fechar janela',exact=True).click();expect(name).to_be_focused()
   # All draft discovery is inside the bell, including server drafts.
   page.get_by_role('button',name=re.compile('^Notificações')).click();bell=page.get_by_role('dialog',name='Notificações',exact=True);expect(bell.get_by_role('heading',name='Rascunhos 1',exact=True)).to_be_visible();expect(bell.get_by_role('button',name='Ver todos os rascunhos guardados (1)',exact=True)).to_be_visible();capture('drafts-in-notifications');bell.get_by_role('button',name='Ver todos os rascunhos guardados (1)',exact=True).click();expect(rows).to_have_count(1);expect(page.get_by_role('combobox',name='Filtrar estado',exact=True)).to_have_value('rascunho');page.get_by_role('button',name='Limpar filtros',exact=True).click();expect(rows).to_have_count(8)
   # Scoped server-backed search opens the existing client and product drawers.
   page.keyboard.press('Control+k');search=page.get_by_role('combobox',name='Pesquisar páginas e registos',exact=True);search.fill('Atlas');option=page.get_by_role('dialog',name='Pesquisar no espa\u00e7o de trabalho',exact=True).get_by_role('option').filter(has_text='Atlas Engenharia').last;expect(option).to_be_visible();option.click();expect(page.get_by_role('dialog',name='Atlas Engenharia',exact=True)).to_be_visible();capture('search-client-drawer');page.keyboard.press('Escape')
   page.keyboard.press('Control+k');page.get_by_role('combobox',name='Pesquisar páginas e registos',exact=True).fill('PART-0');expect(page.get_by_role('dialog',name='Pesquisar no espa\u00e7o de trabalho',exact=True).get_by_role('option')).to_have_count(0)
   page.get_by_role('combobox',name='Pesquisar páginas e registos',exact=True).fill('ABB');expect(page.get_by_role('dialog',name='Pesquisar no espa\u00e7o de trabalho',exact=True).get_by_role('option').first).to_be_visible();page.get_by_role('dialog',name='Pesquisar no espa\u00e7o de trabalho',exact=True).get_by_role('option').first.click();expect(page.locator('.product-detail-drawer')).to_be_visible();capture('search-product-drawer');page.keyboard.press('Escape')
   # A scope change unmounts the palette and cannot keep old result labels.
   page.keyboard.press('Control+k');page.get_by_role('combobox',name='Pesquisar páginas e registos',exact=True).fill('Atlas');expect(page.get_by_role('dialog',name='Pesquisar no espa\u00e7o de trabalho',exact=True).get_by_role('option').filter(has_text='Atlas Engenharia').last).to_be_visible();page.evaluate("window.__qa.clientFeed=[{...window.__qa.workspaceBudgets[2],id:'client-proposal',company_id:'customer',company:{id:'customer',name:'Cliente'},items:[{id:'published-line',description:'Artigo publicado',quantity:1,unit_price:480}]}];window.__qa.changeProfile({role:'client',collaborator_type:'client',company_id:'customer',organization_id:'org-b'})");expect(page.get_by_role('dialog')).to_have_count(0);expect(page.locator('.portal-page')).to_be_visible();capture('client-portal-1440');expect(page.get_by_role('button',name='Novo or\u00e7amento',exact=True)).to_have_count(0);expect(page.get_by_text('Custo interno',exact=True)).to_have_count(0);page.set_viewport_size({'width':390,'height':844});assert page.locator('.portal-welcome h2').bounding_box()['width']>=200;assert page.locator('.portal-welcome').bounding_box()['height']<=260;capture('client-portal-390');page.set_viewport_size({'width':1440,'height':900});page.keyboard.press('Control+k');expect(page.get_by_role('dialog',name='Pesquisar no espa\u00e7o de trabalho',exact=True).get_by_role('option').filter(has_text='Atlas Engenharia')).to_have_count(0);page.keyboard.press('Escape');page.evaluate("window.__qa.changeProfile({role:'company_admin',collaborator_type:'internal',company_id:null,organization_id:'org-a'})")
   nav('Orçamentos');page.get_by_role('button',name='Abrir ORC-2026-0001',exact=True).click();page.get_by_role('heading',name='Editar orçamento',exact=True).wait_for();expect(page.locator('.quote-editor-header').get_by_text('Rascunho',exact=True)).to_have_count(0)
   page.keyboard.press('Alt+i');expect(page.get_by_role('combobox',name='Componente do catálogo',exact=True)).to_be_enabled();page.get_by_role('button',name='Duplicar linha PART-0',exact=True).click();expect(page.locator('.quote-items-card tbody tr')).to_have_count(2)
   page.locator('.quote-items-card tbody tr').nth(1).get_by_text('Editar artigo',exact=True).click();page.locator('.quote-items-card tbody tr').nth(1).get_by_role('textbox',name='Descrição de PART-0',exact=True).fill('Linha duplicada');page.get_by_role('button',name='Mover para cima PART-0',exact=True).nth(1).click();expect(page.locator('.quote-items-card tbody tr').first).to_contain_text('Linha duplicada')
   quantity=page.get_by_role('textbox',name='Quantidade de Linha duplicada',exact=True);quantity.fill('1,5');quantity.press('Control+s');page.wait_for_function("window.__qa.saves.some(s=>s.p_items?.[0]?.quantity===1.5)");saved=page.evaluate('window.__qa.saves.at(-1).p_items');assert saved[0]['description']=='Linha duplicada' and saved[0]['quantity']==1.5;assert len({item['id'] for item in saved})==2;expect(page.locator('.quote-financial-total')).to_contain_text(re.compile(r'1\s?476,00'));capture('editor-items-1440')
   page.get_by_role('button',name='Dados',exact=True).click()
   for width,height in [(1920,1080),(1440,900),(1366,768),(1280,800),(1024,768),(768,1024),(430,932),(390,844),(360,800)]:
    page.set_viewport_size({'width':width,'height':height});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1');boxes=page.locator('.quote-information-fields>.tercis-form-field').evaluate_all('els=>els.map(el=>{const r=el.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom}})');assert all(min(a['right'],b['right'])-max(a['left'],b['left'])<=1 or min(a['bottom'],b['bottom'])-max(a['top'],b['top'])<=1 for i,a in enumerate(boxes) for b in boxes[i+1:]),(width,boxes);capture('editor-info-'+str(width))
   page.set_viewport_size({'width':1440,'height':900});page.get_by_role('button',name='Voltar',exact=True).click();nav('Defini\u00e7\u00f5es')
   postal=page.get_by_role('textbox',name='Código postal',exact=True);assert 120<=postal.bounding_box()['width']<=160
   capture('settings-fields-1440')
   # Mobile geometry: menu, drawers and large monetary values stay within bounds.
   for width,height in [(430,932),(390,844),(360,800)]:
    page.set_viewport_size({'width':width,'height':height});nav('Orçamentos');page.get_by_role('button',name='Cartões',exact=True).click();assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1');capture('quote-cards-'+str(width));page.get_by_role('button',name='Por estado',exact=True).click();assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1');page.locator('.quotes-board').get_by_role('button',name=re.compile('^Mais a\u00e7\u00f5es')).first.click();menu=page.get_by_role('menu');box=menu.bounding_box();assert box['x']>=8 and box['x']+box['width']<=width-8;page.keyboard.press('Escape');page.get_by_role('button',name='Tabela',exact=True).click()
   (out/'accessibility.json').write_text(json.dumps(audits,ensure_ascii=False,indent=2),encoding='utf8');failures=[(r['state'],v['id'],len(v['nodes'])) for r in audits for v in r['violations']];assert not failures,failures;assert not errors,errors
   (out/'result.json').write_text(json.dumps({'status':'pass','captures':len(audits),'browserErrors':errors,'checks':['three quote views','selection CSV','keyboard menus','drawer focus return','drafts only in notifications','scoped entity search','item duplication/order','Ctrl+S decimal commit','field dimensions','mobile collision geometry']},indent=2),encoding='utf8');print('PASS: quote views, CSV, scoped search, draft notifications, line order, decimal save and mobile geometry')
  finally:browser.close();server.shutdown();server.server_close()

if __name__=='__main__':main()
