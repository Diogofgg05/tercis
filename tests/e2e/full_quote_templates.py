"""Full-template production UI with synthetic transport; SQL tested separately."""
import json,os,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect
from design_fixtures import seed_design_workspace

def main():
 class Handler(SimpleHTTPRequestHandler):
  def translate_path(self,path):return super().translate_path('/public'+path if path.startswith(('/fonts/','/preview/','/catalog/')) else path)
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 out=Path('output/design-review/industrial-templates');out.mkdir(parents=True,exist_ok=True)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  try:
   page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce');errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html');expect(page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible();seed_design_workspace(page)
   page.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click();page.get_by_role('button',name='Abrir ORC-2026-0001',exact=True).click()
   page.keyboard.press('Control+s');page.wait_for_function('window.__qa.saves.length===1')
   def open_models():
    page.get_by_role('button',name='Mais ações de ORC-CONFIRMED',exact=True).click();page.get_by_role('menuitem',name='Modelos de orçamento ORC-CONFIRMED',exact=True).click()
   open_models();dialog=page.get_by_role('dialog',name='Modelos de orçamento',exact=True)
   dialog.get_by_role('textbox',name='Nome do modelo',exact=True).fill('Industrial reusable template');dialog.get_by_role('button',name='Guardar como modelo',exact=True).click()
   expect(dialog.get_by_text('Industrial reusable template',exact=True)).to_be_visible();assert page.evaluate('window.__qa.documentTemplates.length')==1
   page.screenshot(path=str(out/'models-1440.png'));dialog.get_by_role('button',name='Fechar',exact=True).click()
   title=page.get_by_placeholder('Ex.: Quadro geral de baixa tensão');title.fill('Current proposal title')
   open_models();expect(dialog.get_by_role('button',name='Guardar como modelo',exact=True)).to_be_disabled()
   dialog.get_by_role('button',name='Aplicar modelo',exact=True).click()
   confirmation=page.get_by_role('dialog',name='Substituir o conteúdo da proposta?',exact=True);expect(confirmation).to_be_visible()
   page.set_viewport_size({'width':390,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1');page.screenshot(path=str(out/'confirmation-390.png'))
   confirmation.get_by_role('button',name='Aplicar conteúdo',exact=True).click();expect(dialog).to_have_count(0);expect(title).to_have_value('Current proposal title')
   assert page.evaluate('window.__qa.saves.length')==1,'Applying a template must not implicitly save or publish'
   assert not errors,errors
   (out/'results.json').write_text(json.dumps({'createdFromSavedVersion':True,'unsavedTemplateCreationDisabled':True,'replacementConfirmation':True,'targetTitlePreserved':True,'noImplicitSave':True,'browserErrors':errors},indent=2),encoding='utf8')
   print('PASS: full template creation, unsaved protection, explicit replacement and preserved destination')
  finally:browser.close();server.shutdown();server.server_close()

if __name__=='__main__':main()
