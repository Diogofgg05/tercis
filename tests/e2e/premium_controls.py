"""Actual popovers, native change events, validation, focus and disabled controls."""
import json,os,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect
from design_fixtures import seed_design_workspace

def main():
 class Handler(SimpleHTTPRequestHandler):
  def translate_path(self,path):return super().translate_path('/public'+path if path.startswith(('/catalog/','/fonts/','/preview/')) else path)
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 out=Path('output/design-review')/os.environ.get('TERCIS_CONTROL_PASS','refinement-controls');out.mkdir(parents=True,exist_ok=True)
 origin=f'http://127.0.0.1:{server.server_port}';audits=[];errors=[]
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  try:
   page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce');page.on('pageerror',lambda error:errors.append(str(error)))
   def capture(name):
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(name,'overflow')
    page.screenshot(path=str(out/(name+'.png')),full_page=True)
    if not page.evaluate('Boolean(window.axe)'):page.add_script_tag(path=str(Path('.tools.local/accessibility/node_modules/axe-core/axe.min.js')))
    report=page.evaluate("async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return {violations:r.violations,incomplete:r.incomplete.map(v=>({id:v.id,nodes:v.nodes.length}))};}")
    audits.append({'state':name,**report})
   def popup():return page.locator('[data-tercis-select-popup]')
   for width,height in [(1440,900),(1024,768),(390,844),(360,800)]:
    page.set_viewport_size({'width':width,'height':height});page.goto(origin+'/.tools.local/design-states/index.html?state=controls');page.get_by_role('heading',name='Controlos Tercis',exact=True).wait_for();page.evaluate('async()=>await document.fonts.ready')
    field=page.get_by_role('combobox',name='Setor de atividade',exact=True);field.hover();capture('fields-'+str(width));field.focus();capture('focus-'+str(width));field.click();expect(popup()).to_be_visible();query=popup().get_by_role('combobox');expect(query).to_be_focused();capture('select-open-'+str(width))
    box=popup().bounding_box();assert box['x']>=10 and box['x']+box['width']<=width-10,(width,box)
    expect(popup().get_by_role('option',name='Opção indisponível',exact=True)).to_have_attribute('aria-disabled','true')
    query.fill('manutenção');expect(popup().get_by_role('option')).to_have_count(1);page.keyboard.press('Enter');expect(field).to_have_value('services');expect(popup()).to_have_count(0);expect(field).to_be_focused()
    field.press('ArrowDown');expect(popup()).to_be_visible();page.keyboard.press('Escape');expect(popup()).to_have_count(0);expect(field).to_be_focused()
    field.click();expect(popup().get_by_role('combobox')).to_be_focused();page.keyboard.press('Tab');expect(popup()).to_have_count(0);expect(page.get_by_role('spinbutton',name='Quantidade',exact=True)).to_be_focused()
    field.click();expect(popup().get_by_role('combobox')).to_be_focused();page.get_by_role('textbox',name='Nome do projeto',exact=True).click();expect(page.get_by_role('textbox',name='Nome do projeto',exact=True)).to_be_focused()
    expect(page.get_by_role('combobox',name='Campo desativado',exact=True)).to_be_disabled();expect(page.get_by_role('textbox',name='Email',exact=True)).to_have_attribute('aria-invalid','true')
    switch=page.get_by_role('switch',name='Densidade compacta',exact=True);expect(switch).to_be_checked();switch.uncheck();expect(switch).not_to_be_checked();switch.focus();switch.press('Space');expect(switch).to_be_checked()
    page.get_by_role('checkbox',name='Incluir IVA',exact=True).uncheck();page.get_by_role('radio',name='Serviço',exact=True).check();capture('selected-'+str(width))
   # A real page must receive the real native change event, including server filters.
   page.set_viewport_size({'width':1440,'height':900});page.goto(origin+'/.tools.local/phase30/index.html');page.get_by_role('heading',name='Visão geral',exact=True).wait_for();seed_design_workspace(page)
   page.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click();field=page.get_by_role('combobox',name='Filtrar estado',exact=True);field.click();expect(popup().get_by_role('combobox')).to_be_focused();popup().get_by_role('combobox').fill('Enviado');popup().get_by_role('option',name='Enviado',exact=True).click();expect(field).to_have_value('enviado');expect(page.locator('.quotes-desktop-list tbody tr')).to_have_count(1);capture('live-budget-filter')
   page.locator('aside.tercis-sidebar').get_by_role('button',name='Equipa',exact=True).click();page.get_by_role('button',name='Criar colaborador',exact=True).click();dialog=page.get_by_role('dialog',name='Criar conta da empresa',exact=True);expect(dialog).to_be_visible();expect(dialog.locator('select')).to_have_count(0);page.keyboard.press('Escape')
   page.goto(origin+'/.tools.local/design-states/index.html?state=controls');page.get_by_role('button',name='Formulário em janela',exact=True).click();dialog=page.get_by_role('dialog',name='Opções do projeto',exact=True);sector=dialog.get_by_role('combobox',name='Setor da janela',exact=True);sector.click();expect(popup().get_by_role('combobox')).to_be_focused();page.keyboard.press('Escape');expect(dialog).to_be_visible();expect(sector).to_be_focused();sector.click();expect(popup().get_by_role('combobox')).to_be_focused();page.keyboard.press('Tab');expect(dialog.get_by_role('textbox',name='Responsável',exact=True)).to_be_focused();capture('nested-dialog-focus');page.keyboard.press('Escape')
   # Exercise the split production components with a delayed, then failed chunk.
   page.close();page=browser.new_page(viewport={'width':1024,'height':768},reduced_motion='reduce');page.on('pageerror',lambda error:errors.append(str(error)));held=[]
   page.route('**/SelectPopup-*.js',lambda route:held.append(route));page.goto(origin+'/.tools.local/controls-network/index.html');page.get_by_role('textbox',name='Observações',exact=True).fill('Texto preservado durante a abertura do menu')
   field=page.get_by_role('combobox',name='Setor de atividade',exact=True);field.click();expect(page.get_by_role('status').filter(has_text='A abrir opções…')).to_be_visible();capture('chunk-loading');field.press('Escape');expect(field).to_have_attribute('aria-expanded','false');expect(page.get_by_role('status').filter(has_text='A abrir opções…')).to_have_count(0)
   for route in held:route.continue_()
   page.wait_for_load_state('networkidle');expect(popup()).to_have_count(0);expect(page.get_by_role('textbox',name='Observações',exact=True)).to_have_value('Texto preservado durante a abertura do menu')
   page.close();page=browser.new_page(viewport={'width':1024,'height':768},reduced_motion='reduce');page.on('pageerror',lambda error:errors.append(str(error)));page.route('**/SelectPopup-*.js',lambda route:route.abort());page.goto(origin+'/.tools.local/controls-network/index.html');page.get_by_role('textbox',name='Observações',exact=True).fill('Texto preservado após falha do menu')
   field=page.get_by_role('combobox',name='Setor de atividade',exact=True);field.click();page.wait_for_function('document.querySelector("select")?.getAttribute("aria-expanded")===null');field.select_option('energy');expect(field).to_have_value('energy');expect(page.get_by_role('textbox',name='Observações',exact=True)).to_have_value('Texto preservado após falha do menu');capture('chunk-error-preserved')
   (out/'accessibility.json').write_text(json.dumps(audits,ensure_ascii=False,indent=2),encoding='utf8')
   failures=[(r['state'],v['id'],len(v['nodes'])) for r in audits for v in r['violations']]
   assert not failures,failures;assert not errors,errors
   (out/'result.json').write_text(json.dumps({'status':'pass','captures':len(audits),'browserErrors':errors,'violations':len(failures),'checks':['pointer and keyboard selection','search and option groups','disabled and validation states','native change event and server filter','Escape, Tab and outside focus','switch/checkbox/radio','nested dialog']},indent=2),encoding='utf8')
   print('PASS: shared controls, searchable popovers, real filters, nested focus and all input states',flush=True)
  except Exception:
   page.screenshot(path=str(out/'failure.png'),full_page=True);(out/'accessibility.json').write_text(json.dumps(audits,ensure_ascii=False,indent=2),encoding='utf8');raise
  finally:browser.close();server.shutdown();server.server_close()

if __name__=='__main__':main()
