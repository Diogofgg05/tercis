"""Public product page: actual screenshots, responsive geometry and auth navigation."""
import json,os,re,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect

VIEWPORTS=[(1920,1080),(1728,1117),(1440,900),(1366,768),(1280,800),(1024,768),(768,1024),(430,932),(390,844),(360,800)]

def main():
 class Handler(SimpleHTTPRequestHandler):
  def translate_path(self,path):return super().translate_path('/public'+path if path.startswith(('/preview/','/fonts/','/catalog/')) else path)
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 out=Path('output/design-review')/os.environ.get('TERCIS_PUBLIC_PASS','tercis-ui-public');out.mkdir(parents=True,exist_ok=True)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  try:
   page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce');errors=[];page.on('pageerror',lambda e:errors.append(str(e)));audits=[];geometry=[]
   page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/design-states/index.html?state=landing')
   page.get_by_role('heading',name=re.compile('O seu próximo')).wait_for();page.evaluate('async()=>await document.fonts.ready')
   axe=Path('.tools.local/accessibility/node_modules/axe-core/axe.min.js')
   if axe.exists():page.add_script_tag(path=str(axe))
   for width,height in VIEWPORTS:
    page.set_viewport_size({'width':width,'height':height});page.evaluate('async()=>{for(let y=0;y<document.documentElement.scrollHeight;y+=innerHeight){scrollTo(0,y);await new Promise(r=>setTimeout(r,25));}scrollTo(0,0);}');page.wait_for_function('Array.from(document.images).filter(i=>i.getClientRects().length).every(i=>i.complete&&i.naturalWidth>0)')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(width,'page overflow')
    measured=page.evaluate("""()=>{const rect=el=>{const r=el.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};const overlaps=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;return ['.public-nav','.public-hero','.public-section-heading','.public-hero-actions'].flatMap(selector=>Array.from(document.querySelectorAll(selector)).flatMap(parent=>{const children=Array.from(parent.children).filter(el=>el.getClientRects().length).map(rect);return children.flatMap((a,i)=>children.slice(i+1).filter(b=>overlaps(a,b)).map(b=>({selector,a,b})));}));}""")
    geometry.append({'width':width,'height':height,'unintendedCollisions':measured});assert not measured,(width,measured)
    page.screenshot(path=str(out/f'landing-{width}.png'),full_page=True)
    if axe.exists():
     result=page.evaluate("async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return {violations:r.violations,incomplete:r.incomplete.map(v=>({id:v.id,nodes:v.nodes.length}))};}");audits.append({'width':width,**result})
   page.get_by_role('button',name='Catálogo',exact=True).click();expect(page.get_by_role('heading',name='O detalhe certo para cada projeto.',exact=True)).to_be_visible();expect(page.get_by_role('img',name=re.compile('Página real de catálogo'))).to_be_visible()
   page.get_by_role('button',name='Entrar',exact=True).click();expect(page.get_by_role('heading',name='Bem-vindo de volta',exact=True)).to_be_visible();page.get_by_role('button',name='Esqueceu-se da palavra-passe?',exact=True).click();expect(page.get_by_role('heading',name='Recuperar acesso',exact=True)).to_be_visible();page.get_by_role('button',name='Conhecer o Tercis',exact=True).click();expect(page.get_by_role('heading',name=re.compile('O seu próximo'))).to_be_visible();page.get_by_role('button',name='Criar conta e pedir aprovação',exact=True).click();expect(page.get_by_role('heading',name='Criar conta',exact=True)).to_be_visible();page.get_by_role('button',name='Conhecer o Tercis',exact=True).click();page.go_back();expect(page.get_by_role('heading',name='Criar conta',exact=True)).to_be_visible()
   (out/'accessibility.json').write_text(json.dumps(audits,ensure_ascii=False,indent=2),encoding='utf8');(out/'geometry.json').write_text(json.dumps(geometry,indent=2),encoding='utf8');failures=[(r['width'],v['id'],len(v['nodes'])) for r in audits for v in r['violations']];assert not failures,failures;assert not errors,errors
   print('PASS: public page at all ten requested sizes, real previews, no collisions and login/register/recovery/back navigation')
  finally:browser.close();server.shutdown();server.server_close()

if __name__=='__main__':main()
