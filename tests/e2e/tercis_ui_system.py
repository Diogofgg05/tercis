"""Real shared components and persisted density; transport stays isolated."""
import json, os, threading
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright, expect

VIEWPORTS = [(1920,1080),(1440,900),(1366,768),(1024,768),(768,1024),(430,932),(390,844),(360,800)]

def main():
 class Handler(SimpleHTTPRequestHandler):
  def log_message(self,*args): pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
 threading.Thread(target=server.serve_forever,daemon=True).start()
 out=Path('output/design-review/global-system-components');out.mkdir(parents=True,exist_ok=True)
 results=[];errors=[]
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  try:
   page=browser.new_page(reduced_motion='reduce')
   page.on('pageerror',lambda error:errors.append(str(error)))
   page.goto(os.environ.get('TERCIS_DEV_ORIGIN','http://127.0.0.1:5174')+'/__tercis-ui')
   expect(page.get_by_role('heading',name='Fundamentos e componentes')).to_be_visible()
   page.evaluate('async()=>await document.fonts.ready')
   page.add_script_tag(path='.tools.local/accessibility/node_modules/axe-core/axe.min.js')
   for width,height in VIEWPORTS:
    page.set_viewport_size({'width':width,'height':height})
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(width,'page overflow')
    geometry=page.locator('.tc-card-grid').evaluate_all('''grids=>grids.map(grid=>Array.from(grid.children).map(card=>{const r=card.getBoundingClientRect();const footer=card.querySelector('.tc-card-footer')?.getBoundingClientRect();return {top:r.top,height:r.height,bottom:r.bottom,footer:footer?.bottom};}))''')
    for grid in geometry:
     for card in grid:
      row=[c for c in grid if abs(c['top']-card['top'])<1]
      assert max(c['height'] for c in row)-min(c['height'] for c in row)<2,(width,'unequal card heights',row)
      footers=[c['footer'] for c in row if c.get('footer') is not None]
      assert not footers or max(footers)-min(footers)<2,(width,'footer alignment',footers)
    audit=page.evaluate("async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return r.violations}")
    results.append({'width':width,'height':height,'geometry':geometry,'violations':audit})
    page.screenshot(path=str(out/f'components-{width}.png'),full_page=True)
   for label in ['Abrir modal','Abrir drawer']:
    trigger=page.get_by_role('button',name=label,exact=True);trigger.click()
    dialog=page.get_by_role('dialog');expect(dialog).to_be_visible()
    assert dialog.evaluate('(el)=>el.contains(document.activeElement)')
    page.keyboard.press('Escape');expect(dialog).to_have_count(0);expect(trigger).to_be_focused()
   page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html')
   expect(page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible()
   page.set_viewport_size({'width':1440,'height':900})
   page.locator('aside.tercis-sidebar').get_by_role('button',name='Definições',exact=True).click()
   page.get_by_role('button',name='Preferências',exact=True).click()
   density=page.get_by_role('combobox',name='Densidade visual',exact=True)
   for value,label in [('comfortable','Confortável'),('spacious','Espaçosa'),('compact','Compacta')]:
    density.click();page.locator('[data-tercis-select-popup]').get_by_role('option',name=label,exact=True).click()
    expect(page.locator('html')).to_have_attribute('data-density',value)
    assert page.evaluate("localStorage.getItem('tercis:ui-density')")==value
    page.reload();expect(page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible()
    expect(page.locator('html')).to_have_attribute('data-density',value)
    page.locator('aside.tercis-sidebar').get_by_role('button',name='Definições',exact=True).click()
    page.get_by_role('button',name='Preferências',exact=True).click()
   (out/'results.json').write_text(json.dumps({'screens':results,'browserErrors':errors,'densityPersistence':True,'dialogEscapeFocusReturn':True},ensure_ascii=False,indent=2),encoding='utf8')
   assert not errors,errors
   assert not [r for r in results if r['violations']],[(r['width'],[v['id'] for v in r['violations']]) for r in results if r['violations']]
   print('PASS: shared cards at eight viewports, modal/drawer focus, three persisted density modes')
  finally:browser.close();server.shutdown();server.server_close()

if __name__=='__main__':main()
