"""Exercise the shared production fields, native events and calendar keyboard model."""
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
 out=Path('output/design-review')/os.environ.get('TERCIS_FIELD_PASS','global-system-fields');out.mkdir(parents=True,exist_ok=True)
 errors=[];audits=[];geometry=[]
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  try:
   page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce');page.on('pageerror',lambda error:errors.append(str(error)))
   origin=f'http://127.0.0.1:{server.server_port}'
   popup=lambda:page.locator('[data-tercis-date-popup]')
   def capture(name):
    page.evaluate('async()=>{await document.fonts.ready}')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),name
    page.screenshot(path=str(out/(name+'.png')),full_page=False)
    if not page.evaluate('Boolean(window.axe)'):page.add_script_tag(path=str(Path('.tools.local/accessibility/node_modules/axe-core/axe.min.js')))
    audit=page.evaluate("async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return {violations:r.violations,incomplete:r.incomplete.map(v=>({id:v.id,nodes:v.nodes.length}))};}")
    audits.append({'state':name,**audit})
   def open_date(field):
    field.focus();field.press('Alt+ArrowDown');expect(popup()).to_be_visible();expect(popup()).to_be_in_viewport(ratio=1)
    box=popup().bounding_box();viewport=page.viewport_size
    assert box['x']>=-1 and box['x']+box['width']<=viewport['width']+1,(viewport,box)
    assert box['y']>=-1 and box['y']+box['height']<=viewport['height']+1,(viewport,box)
    geometry.append({'viewport':viewport,'popup':box})
   for width,height in [(1440,900),(1024,768),(390,844),(360,800)]:
    page.set_viewport_size({'width':width,'height':height});page.goto(origin+'/.tools.local/design-states/index.html?state=controls')
    field=page.get_by_label('Data limitada',exact=True);expect(field).to_have_accessible_description('Entre 2024 e 2028.')
    open_date(field);expect(popup().get_by_role('button',name='28 de fevereiro de 2026',exact=True)).to_be_focused();capture('calendar-'+str(width))
    page.keyboard.press('PageDown');expect(popup().get_by_role('button',name='28 de março de 2026',exact=True)).to_be_focused();page.keyboard.press('ArrowRight');page.keyboard.press('Enter');expect(field).to_have_value('2026-03-29');expect(page.get_by_label('Data selecionada',exact=True)).to_have_text('2026-03-29');expect(field).to_be_focused()
    field.fill('2024-02-29');open_date(field);page.keyboard.press('Shift+PageDown');expect(popup().get_by_role('button',name='28 de fevereiro de 2025',exact=True)).to_be_focused();page.keyboard.press('Escape');expect(field).to_have_value('2024-02-29')
    field.fill('2024-01-01');open_date(field);page.keyboard.press('PageUp');outside=popup().get_by_role('button',name='31 de dezembro de 2023',exact=True);expect(outside).to_have_attribute('aria-disabled','true');outside.click(force=True);expect(field).to_have_value('2024-01-01');expect(popup()).to_be_visible();page.keyboard.press('Escape')
    open_date(field);popup().get_by_role('button',name='Escolher mês e ano',exact=True).click();popup().get_by_role('button',name='Escolher ano',exact=True).click();popup().get_by_role('button',name='2026',exact=True).click();popup().get_by_role('button',name='dez',exact=True).click();popup().get_by_role('button',name='12 de dezembro de 2026',exact=True).click();expect(field).to_have_value('2026-12-12');expect(page.get_by_label('Data selecionada',exact=True)).to_have_text('2026-12-12')
    open_date(field);popup().get_by_role('button',name='Limpar',exact=True).click();expect(field).to_have_value('');expect(page.get_by_label('Data selecionada',exact=True)).to_have_text('')
    read_only=page.get_by_label('Data só de leitura',exact=True);read_only.focus();read_only.press('Alt+ArrowDown');expect(popup()).to_have_count(0);expect(page.get_by_label('Data indisponível',exact=True)).to_be_disabled()
    page.get_by_label('Documento de teste',exact=True).set_input_files({'name':'configuracao.pdf','mimeType':'application/pdf','buffer':b'%PDF-1.4 test fixture'});expect(page.get_by_label('Documento de teste',exact=True)).to_have_accessible_description('configuracao.pdf');capture('field-states-'+str(width))
    page.get_by_role('button',name='Formulário em janela',exact=True).click();dialog=page.get_by_role('dialog',name='Opções do projeto',exact=True);responsible=dialog.get_by_role('textbox',name='Responsável',exact=True);responsible.fill('Texto preservado');nested=dialog.get_by_label('Prazo da janela',exact=True);open_date(nested);capture('nested-calendar-'+str(width));page.keyboard.press('Escape');expect(dialog).to_be_visible();expect(nested).to_be_focused();expect(responsible).to_have_value('Texto preservado');page.keyboard.press('Escape')
   page.set_viewport_size({'width':1440,'height':900});page.goto(origin+'/.tools.local/design-states/index.html?state=controls');unbounded=page.get_by_label('Data de emissão',exact=True)
   unbounded.fill('9999-12-31');open_date(unbounded);page.keyboard.press('PageDown');expect(popup().get_by_role('button',name='31 de dezembro de 9999',exact=True)).to_be_focused();capture('calendar-year-limits');page.keyboard.press('Escape')
   unbounded.fill('0099-02-28');open_date(unbounded);page.keyboard.press('PageDown');page.keyboard.press('Enter');expect(unbounded).to_have_value('0099-03-28')
   page.goto(origin+'/.tools.local/phase30/index.html');page.get_by_role('heading',name='Visão geral',exact=True).wait_for();seed_design_workspace(page)
   page.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click();page.get_by_role('button',name='Filtros e ordenação',exact=True).click();date=page.get_by_label('Data do orçamento desde',exact=True);date.fill('2026-11-01');open_date(date);popup().get_by_role('button',name='15 de novembro de 2026',exact=True).click();expect(date).to_have_value('2026-11-15');page.wait_for_timeout(500)
   assert page.evaluate('window.__qa.calls.some(call=>call.rpc==="tercis_budget_workspace_page"&&call.args?.p_date_from==="2026-11-15")'),'Calendar did not reach the server filter'
   capture('live-budget-date')
   # A delayed or failed calendar chunk must preserve the form and focus choice.
   page.close();page=browser.new_page(viewport={'width':1024,'height':768},reduced_motion='reduce');page.on('pageerror',lambda error:errors.append(str(error)));held=[]
   page.route('**/DateCalendar-*.js',lambda route:held.append(route));page.goto(origin+'/.tools.local/controls-network/index.html');notes=page.get_by_role('textbox',name='Observações',exact=True);notes.fill('Texto protegido durante o carregamento')
   field=page.get_by_label('Data limitada',exact=True);field.click();expect(page.get_by_role('status').filter(has_text='A abrir calendário…')).to_be_visible();capture('calendar-chunk-loading');field.press('Escape');expect(popup()).to_have_count(0)
   for route in held:route.continue_()
   page.wait_for_load_state('networkidle');expect(popup()).to_have_count(0);expect(notes).to_have_value('Texto protegido durante o carregamento')
   page.close();page=browser.new_page(viewport={'width':1024,'height':768},reduced_motion='reduce');page.on('pageerror',lambda error:errors.append(str(error)));page.route('**/DateCalendar-*.js',lambda route:route.abort());page.goto(origin+'/.tools.local/controls-network/index.html');notes=page.get_by_role('textbox',name='Observações',exact=True);notes.fill('Texto protegido após falha do calendário')
   field=page.get_by_label('Data limitada',exact=True);field.click();page.wait_for_function('!document.querySelector("input[min]")?.hasAttribute("data-date-enhanced")');field.fill('2026-03-01');expect(page.get_by_label('Data selecionada',exact=True)).to_have_text('2026-03-01');expect(notes).to_have_value('Texto protegido após falha do calendário');capture('calendar-chunk-error')
   failures=[(row['state'],violation['id'],len(violation['nodes'])) for row in audits for violation in row['violations']]
   assert not failures,failures;assert not errors,errors
   (out/'result.json').write_text(json.dumps({'status':'pass','captures':len(audits),'browserErrors':errors,'violations':0,'checks':['native ISO and change events','keyboard and leap years','month and year selection','date limits and clearing','read-only and disabled','file input and descriptions','nested modal focus and data preservation','real server filter']},indent=2),encoding='utf8')
   print('PASS: shared inputs, calendar grid, keyboard, date limits, files and nested focus',flush=True)
  except Exception:
   page.screenshot(path=str(out/'failure.png'),full_page=True);raise
  finally:
   (out/'accessibility.json').write_text(json.dumps(audits,ensure_ascii=False,indent=2),encoding='utf8');(out/'geometry.json').write_text(json.dumps(geometry,indent=2),encoding='utf8');browser.close();server.shutdown();server.server_close()

if __name__=='__main__':main()
