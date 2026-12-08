"""Visual/auth component states only; does not assert hosted authentication."""
import json,os,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
from tercis_ui_system import VIEWPORTS

def main():
 class Handler(SimpleHTTPRequestHandler):
  def translate_path(self,path):return super().translate_path('/public'+path if path.startswith(('/fonts/','/preview/','/catalog/')) else path)
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 out=Path('output/design-review/global-system-auth');out.mkdir(parents=True,exist_ok=True)
 audits=[];errors=[]
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  try:
   page=browser.new_page(reduced_motion='reduce');page.on('pageerror',lambda error:errors.append(str(error)))
   for state in ['login','recovery','pending','mfa']:
    page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/design-states/index.html?state={state}')
    page.locator('#root h1,#root h2').first.wait_for()
    page.evaluate('async()=>await document.fonts.ready')
    page.add_script_tag(path='.tools.local/accessibility/node_modules/axe-core/axe.min.js')
    for width,height in VIEWPORTS:
     page.set_viewport_size({'width':width,'height':height})
     assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(state,width,'overflow')
     audit=page.evaluate("async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return {violations:r.violations,incomplete:r.incomplete.map(v=>({id:v.id,nodes:v.nodes.length}))}}")
     audits.append({'state':state,'width':width,'height':height,**audit})
     page.screenshot(path=str(out/f'{state}-{width}.png'),full_page=True)
   (out/'results.json').write_text(json.dumps({'screens':audits,'browserErrors':errors},ensure_ascii=False,indent=2),encoding='utf8')
   assert not errors,errors
   assert not [r for r in audits if r['violations']],[(r['state'],r['width'],[v['id'] for v in r['violations']]) for r in audits if r['violations']]
   print('PASS: login, recovery, pending approval and MFA at eight viewports; no overflow or axe violations')
  finally:browser.close();server.shutdown();server.server_close()

if __name__=='__main__':main()
