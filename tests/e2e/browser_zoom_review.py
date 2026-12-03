"""Native Chromium page zoom through a disposable profile, never CSS zoom."""
import json,math,os,tempfile,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect
from design_fixtures import seed_design_workspace

def main():
 class Handler(SimpleHTTPRequestHandler):
  def translate_path(self,path):return super().translate_path('/public'+path if path.startswith(('/catalog/','/fonts/','/preview/')) else path)
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 out=Path('output/design-review')/os.environ.get('TERCIS_ZOOM_PASS','refinement-zoom');out.mkdir(parents=True,exist_ok=True)
 reports=[];errors=[];geometry=[]
 try:
  with sync_playwright() as pw:
   for factor in [1.25,1.5,2]:
    # Chromium stores default zoom by storage partition; "x" is the default one.
    with tempfile.TemporaryDirectory(prefix='tercis-native-zoom-',dir=Path('.tools.local').resolve()) as folder:
     assert Path(folder).resolve().is_relative_to(Path('.tools.local').resolve())
     profile=Path(folder);(profile/'Default').mkdir()
     (profile/'Default/Preferences').write_text(json.dumps({'partition':{'default_zoom_level':{'x':math.log(factor)/math.log(1.2)}}}),encoding='utf8')
     context=pw.chromium.launch_persistent_context(folder,executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True,no_viewport=True,reduced_motion='reduce',args=['--window-size=1440,900'])
     try:
      page=context.pages[0];page.on('pageerror',lambda error:errors.append(str(error)))
      page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html');page.get_by_role('heading',name='Visão geral',exact=True).wait_for();seed_design_workspace(page)
      measured=page.evaluate('({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,outerWidth,outerHeight})');assert abs(measured['dpr']-factor)<.01,(factor,measured)
      geometry.append({'zoom':factor,**measured})
      def nav(label):
       if page.evaluate('innerWidth')<1024:page.get_by_role('button',name='Abrir navegação',exact=True).click()
       page.locator('aside.tercis-sidebar').get_by_role('button',name=label,exact=True).click()
      def capture(name,full=True):
       page.evaluate('async()=>{await document.fonts.ready;for(let y=0;y<document.documentElement.scrollHeight;y+=innerHeight){scrollTo(0,y);await new Promise(r=>setTimeout(r,20));}scrollTo(0,0)}')
       assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(name,'horizontal overflow')
       page.screenshot(path=str(out/f'{name}-{int(factor*100)}.png'),full_page=full)
       if not page.evaluate('Boolean(window.axe)'):page.add_script_tag(path=str(Path('.tools.local/accessibility/node_modules/axe-core/axe.min.js')))
       audit=page.evaluate("async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return {violations:r.violations,incomplete:r.incomplete.map(v=>({id:v.id,nodes:v.nodes.length}))};}")
       reports.append({'state':name,'zoom':factor,**audit})
      for key,label in [('dashboard','Visão geral'),('budgets','Orçamentos'),('companies','Clientes'),('catalog','Catálogo'),('team','Equipa'),('reports','Relatórios'),('access','Perfis e acessos'),('settings','Definições'),('chat','Mensagens')]:
       nav(label);page.wait_for_timeout(150);capture(key)
      nav('Catálogo');page.locator('.product-card-photo').first.click();expect(page.locator('.product-detail-drawer')).to_be_visible()
      box=page.get_by_role('dialog').bounding_box();assert box['y']+box['height']<=page.evaluate('innerHeight')+1,(factor,box)
      capture('product',False);page.keyboard.press('Escape')
      nav('Orçamentos');page.get_by_role('button',name='Abrir ORC-2026-0001',exact=True).click();page.get_by_role('heading',name='Quadro geral de baixa tensão',exact=True).wait_for();capture('editor-info')
      for name,label in [('items','Artigos e serviços'),('panels','Quadros elétricos'),('costs','Rentabilidade'),('documents','Documentos'),('history','Histórico')]:
       page.get_by_role('navigation',name='Secções do orçamento').get_by_role('button',name=label,exact=False).click();capture('editor-'+name)
      print('PASS native browser zoom '+str(int(factor*100))+'%',flush=True)
     finally:context.close()
  (out/'accessibility.json').write_text(json.dumps(reports,ensure_ascii=False,indent=2),encoding='utf8')
  (out/'geometry.json').write_text(json.dumps(geometry,indent=2),encoding='utf8')
  failures=[(r['state'],r['zoom'],v['id'],len(v['nodes'])) for r in reports for v in r['violations']]
  assert not failures,failures;assert not errors,errors
  (out/'result.json').write_text(json.dumps({'status':'pass','nativeBrowserZoom':[125,150,200],'captures':len(reports),'browserErrors':errors,'violations':len(failures)},indent=2),encoding='utf8')
 finally:server.shutdown();server.server_close()

if __name__=='__main__':main()
