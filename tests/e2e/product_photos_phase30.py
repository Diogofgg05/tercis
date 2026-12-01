"""Serve real local image bytes and verify full-fit rendering at device scale 2."""
import os,re,json
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright,expect

def main():
    class Handler(SimpleHTTPRequestHandler):
        def log_message(self,*args):pass
        def translate_path(self,path):
            if path.startswith('/catalog/family/'):return str(Path('public/catalog/family')/Path(path).name)
            if path.startswith('/catalog/verified/'):return str(Path('public/catalog/verified')/Path(path).name)
            if path.startswith('/catalog/'):return str(Path('public/catalog')/Path(path).name)
            return super().translate_path(path)
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(Path.cwd())))
    Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ['TERCIS_BROWSER'],headless=True)
        try:
            for width in [1440,390]:
                context=browser.new_context(viewport={'width':width,'height':950},device_scale_factor=2)
                page=context.new_page();errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
                page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html')
                page.get_by_role('heading',name='Visão geral',exact=True).wait_for()
                photos=[p for p in json.loads(Path('data/abb-product-photos.json').read_text(encoding='utf-8')) if p['model'] in ['S201-C16','S202-C6','S203-C16','S201-B25','S201-B32','S204-C16','S201M-C16','S201-K1']]
                page.evaluate("photos=>{window.__qa.catalogItems=photos.map((p,i)=>({id:'part'+i,code:'ABB-'+p.model,description:p.model,reference:p.reference,brand:'ABB',category:'Disjuntores',sector:'Eletricidade',unit:'un',unit_cost:10,image_url:'/catalog/abb-s201-official.png',image_caption:'Old PDF family photograph',specifications:{Polos:String(p.poles)}}));window.__qa.catalogItems.push({id:'unverified',code:'ABB-S201-D13',description:'Unverified four pole model',reference:'2CDS251001R0131',brand:'ABB',category:'Disjuntores',sector:'Eletricidade',unit:'un',unit_cost:10,image_url:'/catalog/abb-s204-540.jpg'});}",photos)
                if width<768:page.get_by_role('button',name='Abrir navegação',exact=True).click()
                page.locator('aside.tercis-sidebar').get_by_role('button',name='Catálogo',exact=True).click()
                if width>=768:page.get_by_role('button',name='Lista de componentes',exact=True).click()
                for entry in photos:
                    if width>=768:
                        page.locator('tr').filter(has_text='ABB-'+entry['model']).get_by_role('button',name='Ver ficha',exact=True).click()
                    else:
                        page.get_by_role('button',name='Ver informação de '+entry['reference'],exact=True).click()
                    dialog=page.get_by_role('dialog');photo=dialog.locator('.product-photo-large img')
                    expect(photo).to_be_visible()
                    page.wait_for_function("""() => {const image=document.querySelector('.product-photo-large img');return image?.complete&&image.naturalWidth===540&&image.naturalHeight===540;}""")
                    metrics=photo.evaluate("""image=>{const box=image.getBoundingClientRect(),frame=image.parentElement.getBoundingClientRect();return {inside:box.left>=frame.left&&box.top>=frame.top&&box.right<=frame.right+1&&box.bottom<=frame.bottom+1,fit:getComputedStyle(image).objectFit,sharp:image.naturalHeight>=box.height*devicePixelRatio};}""")
                    assert metrics['inside'] and metrics['fit']=='contain' and metrics['sharp'],metrics
                    assert photo.get_attribute('src')==entry['path']
                    expect(dialog.get_by_text(re.compile('^Fotografia verificada: ABB '+re.escape(entry['model'])))).to_be_visible()
                    if entry['model']=='S201-B25':page.screenshot(path=f'.tools.local/abb-b25-{width}.png',full_page=True)
                    dialog.get_by_role('button',name='Fechar ficha',exact=True).click()
                if width>=768:page.locator('tr').filter(has_text='ABB-S201-D13').get_by_role('button',name='Ver ficha',exact=True).click()
                else:page.get_by_role('button',name='Ver informação de 2CDS251001R0131',exact=True).click()
                expect(page.get_by_role('dialog').locator('.product-photo-large img')).to_be_visible()
                expect(page.get_by_role('dialog').locator('.product-photo-family-label')).to_have_text('Imagem de família')
                expect(page.get_by_role('dialog').get_by_text(re.compile('^Imagem de família: ABB S201'))).to_be_visible()
                expect(page.get_by_role('dialog').get_by_text(re.compile('^Fotografia verificada:'))).to_have_count(0)
                assert not errors,errors
                context.close()
        finally:browser.close();server.shutdown();server.server_close()
    print('PASS: exact-reference ABB photos, approved family illustration explicitly labelled, DPR2 desktop and mobile')

if __name__=='__main__':main()
