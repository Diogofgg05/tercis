"""Isolated full-platform visual review; no hosted credentials or production writes."""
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
 folder=Path('output/design-review')/os.environ.get('TERCIS_DESIGN_PASS','before');folder.mkdir(parents=True,exist_ok=True)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  try:
   page=browser.new_page(viewport={'width':1440,'height':1040},reduced_motion='reduce');errors=[]
   page.on('pageerror',lambda error:errors.append(str(error)))
   page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html')
   page.get_by_role('heading',name='Visão geral',exact=True).wait_for()
   page.evaluate('async()=>{await document.fonts.ready;}')
   assert page.evaluate('Array.from(document.fonts).some(font=>font.family.includes("Manrope")&&font.status==="loaded")'),'Production typeface did not load'
   axe=Path('.tools.local/accessibility/node_modules/axe-core/axe.min.js');audits=[];layouts=[]
   if axe.exists():page.add_script_tag(path=str(axe))
   seed_design_workspace(page)
   if os.environ.get('TERCIS_DESIGN_SCENARIO')=='empty':
    page.evaluate("""()=>{const q=window.__qa;q.companies=[];q.workspaceBudgets=[];q.reportRows=[];q.catalogItems=[];q.dashboardSummary={quote_count:0,pending_count:0,approved_count:0,client_count:0,companies_count:0,quote_volume:0,approval_count:0,expiring_count:0,by_status:{},recent:[]};q.changeProfile({full_name:'Revisão sem dados'});}""")
   if os.environ.get('TERCIS_DESIGN_SCENARIO')=='stress':
    page.evaluate("""()=>{const q=window.__qa;q.companies[0].name='Grupo Internacional de Engenharia, Instala\u00e7\u00f5es e Manuten\u00e7\u00e3o de Sistemas Industriais - Unidade de Desenvolvimento T\u00e9cnico e Comercial';q.workspaceBudgets.forEach((b,i)=>{if(i===0){b.name='Projeto de moderniza\u00e7\u00e3o integral da infraestrutura el\u00e9trica, automa\u00e7\u00e3o e controlo de opera\u00e7\u00f5es industriais - fase de execu\u00e7\u00e3o e coloca\u00e7\u00e3o em servi\u00e7o';b.items[0].unit_cost=99999999.99;b.items[0].quantity=99999;}});q.dashboardSummary.recent[0].name=q.workspaceBudgets[0].name;q.dashboardSummary.recent[0].amount=14759852398524;q.dashboardSummary.quote_volume=14759852400000;q.catalogItems[0].description=q.workspaceBudgets[0].name;q.catalogItems[0].unit_cost=99999999.99;q.changeProfile({full_name:'Nome do utilizador muito extenso para verificar alinhamento'});}""")
   entries=[('dashboard','Visão geral'),('budgets','Orçamentos'),('companies','Clientes'),('catalog','Catálogo'),('team','Equipa'),('reports','Relatórios'),('access','Perfis e acessos'),('settings','Definições'),('chat','Mensagens')]
   widths=json.loads(os.environ.get('TERCIS_DESIGN_WIDTHS','[1440,768,390]'))
   viewports=json.loads(os.environ['TERCIS_DESIGN_VIEWPORTS']) if os.environ.get('TERCIS_DESIGN_VIEWPORTS') else [[width,1040 if width>640 else 844] for width in widths]
   for width,height in viewports:
    page.set_viewport_size({'width':width,'height':height})
    for key,label in entries:
     if width<1024:page.get_by_role('button',name='Abrir navegação',exact=True).click()
     page.locator('aside.tercis-sidebar').get_by_role('button',name=label,exact=True).click()
     page.wait_for_function('(view)=>document.querySelector("main[data-view]")?.dataset.view===view',arg=key)
     page.wait_for_timeout(250)
     if key=='budgets':expect(page.locator('.qs-list-metrics')).to_have_attribute('aria-busy','false')
     # Full-page capture must trigger native lazy loading below the viewport.
     page.evaluate('async()=>{for(let y=0;y<document.documentElement.scrollHeight;y+=innerHeight){scrollTo(0,y);await new Promise(r=>setTimeout(r,35));}scrollTo(0,0);}')
     page.wait_for_function('Array.from(document.images).filter(image=>image.getClientRects().length).every(image=>image.complete)',timeout=10000)
     page.evaluate('async()=>{await Promise.all(Array.from(document.images).filter(img=>img.getClientRects().length).map(img=>img.decode().catch(()=>{})));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));}')
     assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2'),(key,width,'horizontal overflow')
     measured=page.evaluate("""()=>{const selectors={page:'.tercis-page',heading:'.tercis-head,.overview-heading',recent:'.overview-detail-grid',catalog:'.catalog-gallery',client:'.client-directory-card',settings:'.settings-content',empty:'.tercis-workspace-empty,.quotes-message',reports:'.reports-analysis',chat:'.direct-chat'};return Object.fromEntries(Object.entries(selectors).map(([name,selector])=>{const el=document.querySelector(selector);if(!el)return[name,null];const r=el.getBoundingClientRect(),s=getComputedStyle(el);return[name,{top:Math.round(r.top+scrollY),height:Math.round(r.height),width:Math.round(r.width),padding:s.padding,minHeight:s.minHeight}];}));}""")
     layouts.append({'view':key,'width':width,**measured})
     page.screenshot(path=str(folder/f'{key}-{width}.png'),full_page=True)
     if os.environ.get('TERCIS_GENERATE_PREVIEWS')=='1' and width==1440 and key in ['dashboard','budgets','companies','catalog'] and os.environ.get('TERCIS_DESIGN_SCENARIO','populated')=='populated':
      import base64
      destination=Path('public/preview');destination.mkdir(parents=True,exist_ok=True)
      capture=base64.b64encode(page.screenshot(full_page=False)).decode('ascii')
      encoded=page.evaluate("""async capture=>{const img=new Image();img.src='data:image/png;base64,'+capture;await img.decode();const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;canvas.getContext('2d').drawImage(img,0,0);return canvas.toDataURL('image/webp',.86).split(',')[1];}""",capture)
      (destination/(key+'.webp')).write_bytes(base64.b64decode(encoded))
     if key=='catalog' and width==1440:
      photos=page.locator('.catalog-gallery .product-photo').evaluate_all("els=>els.map(el=>({html:el.outerHTML,visible:el.getClientRects().length,source:el.querySelector('img')?.currentSrc,width:el.querySelector('img')?.naturalWidth}))")
      (folder/'catalog-rendering.json').write_text(json.dumps(photos,ensure_ascii=False,indent=2),encoding='utf8')
     if axe.exists():
      report=page.evaluate("async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return {violations:r.violations,incomplete:r.incomplete.map(v=>({id:v.id,nodes:v.nodes.length}))};}")
      audits.append({'view':key,'width':width,**report})
   (folder/'layout-metrics.json').write_text(json.dumps(layouts,ensure_ascii=False,indent=2),encoding='utf8')
   (folder/'review-result.json').write_text(json.dumps({'scenario':os.environ.get('TERCIS_DESIGN_SCENARIO','populated'),'captures':len(layouts),'browserErrors':errors,'violations':sum(len(row['violations']) for row in audits)},ensure_ascii=False,indent=2),encoding='utf8')
   if audits:
    (folder/'accessibility.json').write_text(json.dumps(audits,ensure_ascii=False,indent=2),encoding='utf8')
    failures=[(r['view'],r['width'],v['id'],len(v['nodes'])) for r in audits for v in r['violations']]
    assert not failures,failures
   assert not errors,errors
   print('PASS: 9 operational areas at desktop/tablet/mobile, without page errors or horizontal overflow')
  finally:browser.close();server.shutdown();server.server_close()

if __name__=='__main__':main()
