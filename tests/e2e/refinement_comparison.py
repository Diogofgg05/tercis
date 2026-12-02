import os,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
from design_fixtures import seed_design_workspace
class Handler(SimpleHTTPRequestHandler):
 def translate_path(self,path):return super().translate_path('/public'+path if path.startswith(('/catalog/','/fonts/')) else path)
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
out=Path('output/design-review')/os.environ.get('TERCIS_CAPTURE_FOLDER','refinement-targets');out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
 try:
  for width,height in [(1440,900),(390,844)]:
   page=browser.new_page(viewport={'width':width,'height':height},reduced_motion='reduce')
   page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html');page.get_by_role('heading',name='Visão geral',exact=True).wait_for();seed_design_workspace(page)
   page.evaluate("""()=>{const q=window.__qa;q.contacts=['Alice Martins','Bruno Silva','Carolina Santos'].map((full_name,i)=>({id:'peer-'+i,full_name,organization_name:i===1?'Empresa parceira':'Tercis Engenharia',job_title:'Equipa comercial',external:i===1,avatar_url:''}));q.directMessages=Array.from({length:6},(_,i)=>({id:'proof-'+i,sender_id:i%2?'00000000-0000-4000-8000-000000000001':'peer-0',recipient_id:i%2?'peer-0':'00000000-0000-4000-8000-000000000001',body:['Precisamos de confirmar os equipamentos para a proposta.','Envio a documentação técnica.','Recebido. Vou rever a configuração.'][i%3],created_at:'2026-11-'+(28+Math.floor(i/2))+'T12:00:00Z',read_at:null,attachment_path:i===1?'proof/file.pdf':null,attachment_name:i===1?'Ficha técnica.pdf':null}));q.changeProfile({full_name:'Revisão de proporções'});} """)
   def nav(label):
    if width<1024:page.get_by_role('button',name='Abrir navegação',exact=True).click()
    page.locator('aside.tercis-sidebar').get_by_role('button',name=label,exact=True).click();page.wait_for_timeout(300)
   def shot(name):
    page.evaluate('async()=>{await document.fonts.ready;for(let y=0;y<document.documentElement.scrollHeight;y+=innerHeight){scrollTo(0,y);await new Promise(r=>setTimeout(r,25));}scrollTo(0,0)}');page.wait_for_timeout(200);page.screenshot(path=str(out/f'{name}-{width}.png'),full_page=name!='product')
   nav('Catálogo');shot('catalog')
   page.locator('.catalog-component-card button[aria-label^="Ver informa"]').first.click();shot('product');page.keyboard.press('Escape')
   nav('Mensagens');shot('chat-idle');page.locator('.chat-contact').first.click();page.get_by_role('textbox',name='Mensagem',exact=True).wait_for();page.wait_for_timeout(200);shot('chat-active')
   nav('Orçamentos');page.get_by_role('button',name='Abrir ORC-2026-0001',exact=True).click();page.get_by_role('heading',name='Editar orçamento',exact=True).wait_for();shot('editor-info');page.keyboard.press('Alt+i');shot('editor-items')
   page.close()
 finally:browser.close();server.shutdown();server.server_close()
print('Captured 12 comparable production UI states with the current source')
