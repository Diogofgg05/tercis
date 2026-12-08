"""Real editor, library registration and responsive layout; controlled Supabase only."""
import os,re
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright,expect
from recovery_pagination_phase30 import new_draft

def start(browser,url):
    page=browser.new_page(viewport={'width':1440,'height':1000})
    page.on('dialog',lambda dialog:dialog.accept())
    page.goto(url)
    page.get_by_role('heading',name='Visão geral',exact=True).wait_for()
    return page

def main():
    class QuietHandler(SimpleHTTPRequestHandler):
        def log_message(self,*args):pass
        def translate_path(self,path):
            if path.startswith('/catalog/'):
                return str(Path('public/catalog')/Path(path).name)
            return super().translate_path(path)
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(Path.cwd())))
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ['TERCIS_BROWSER'],headless=True)
        errors=[]
        try:
            page=start(browser,url)
            page.on('pageerror',lambda error:errors.append(str(error)))
            page.evaluate("window.__qa.catalogItems=Array.from({length:62},(_,i)=>({id:'part-'+i,code:'ORG-'+String(i).padStart(3,'0'),description:'Existing component '+i,reference:'REAL-'+i,brand:'ABB',category:'Componentes',sector:'Automação',unit:'un',unit_cost:37.25,supplier:'Own supplier',price_pending:i===61}))")
            page.evaluate("window.__qa.companies=[{id:'old-customer',name:'Previous customer',email:'old@example.test',active:true},{id:'selected-customer',name:'Selected industrial customer',email:'selected@example.test',active:true}];window.__qa.changeProfile({full_name:'Refresh customer directory'})")
            new_draft(page,'New commercial design')
            client=page.get_by_role('combobox',name='Selecionar cliente',exact=True)
            client.select_option('old-customer');client.select_option('selected-customer')
            expect(page.locator('.quote-commercial-fields input')).to_have_count(6)
            expect(page.locator('.quote-commercial-fields textarea')).to_have_count(0)
            expect(page.get_by_role('heading',name='Artigos e serviços',exact=True)).to_have_count(0)
            expect(page.get_by_role('textbox',name='Email do cliente',exact=True)).to_have_count(0)
            page.get_by_label('Nome legal do emitente').fill('Commercial Issuer Ltd')
            page.get_by_label('Condições de pagamento').fill('30 days after delivery')
            page.get_by_label('Notas públicas da proposta').fill('Public warranty <script>window.BAD=true</script>')
            page.get_by_label('Observações internas').fill('PRIVATE_COST_NEGOTIATION')
            page.get_by_role('button',name='Pré-visualizar',exact=True).click()
            preview=page.get_by_role('complementary',name='Pré-visualização da proposta')
            expect(preview.get_by_role('heading',name='New commercial design')).to_be_visible()
            page.get_by_role('button',name='Fechar pré-visualização',exact=True).click()
            page.get_by_role('button',name='Itens',exact=True).click()
            page.wait_for_function("window.__qa.calls.some(c=>c.rpc==='tercis_catalog_page_v4'&&c.args.p_page_size===50&&c.args.p_sector==='')")
            # The editor now searches the entire catalog without pagination controls.
            page.get_by_role('searchbox',name='Pesquisar artigos no servidor').fill('ORG-050')
            expect(page.get_by_role('option',name=re.compile('ORG-050'))).to_have_count(1)
            component=page.locator('select').filter(has=page.get_by_role('option',name=re.compile('ORG-050')))
            component.select_option('part-50')
            page.get_by_role('button',name='Adicionar',exact=True).click()
            page.get_by_role('button',name='Pré-visualizar',exact=True).click()
            line=preview.get_by_role('cell').filter(has_text='Existing component 50')
            expect(line).to_be_visible()
            expect(line).to_contain_text('REAL-50')
            assert '37,25' not in preview.inner_text(),'Purchase cost must stay internal'
            with page.expect_popup() as pending:
                page.get_by_role('dialog',name='Pré-visualização do orçamento').get_by_role('button',name='Exportar PDF',exact=True).click()
            document=pending.value
            expect(document.locator('.document-brand').get_by_text('Commercial Issuer Ltd',exact=True)).to_be_visible()
            expect(document.get_by_text('Selected industrial customer',exact=True)).to_be_visible()
            assert 'old@example.test' not in document.locator('body').inner_text()
            assert '30 days after delivery' in document.locator('body').inner_text()
            assert '<script>window.BAD=true</script>' in document.locator('body').inner_text()
            assert 'PRIVATE_COST_NEGOTIATION' not in document.locator('body').inner_text()
            assert document.evaluate('window.BAD') is None,'Document text executed as script'
            document.screenshot(path='.tools.local/commercial-print-preview.png',full_page=True)
            document.close()
            page.get_by_role('button',name='Fechar pré-visualização',exact=True).click()
            page.get_by_role('button',name='Guardar',exact=True).click()
            expect(page.get_by_text(re.compile('^Guardado às'))).to_be_visible()
            saved=page.evaluate('window.__qa.saves.at(-1).p_budget')
            assert saved['company_id']=='selected-customer' and saved['client_email']=='selected@example.test'
            assert saved['commercial_document']['payment_terms']=='30 days after delivery'
            page.get_by_role('button',name='Dados',exact=True).click()
            expect(page.get_by_role('textbox',name='Número do orçamento',exact=True)).to_have_value('ORC-CONFIRMED')
            page.get_by_role('button',name=re.compile('^Itens')).click()
            search=page.get_by_role('searchbox',name='Pesquisar artigos no servidor')
            search.fill('ORG-061')
            option=page.get_by_role('option',name=re.compile('ORG-061'));expect(option).to_have_count(1)
            expect(option).to_be_enabled()
            component=page.get_by_label('Componente do catálogo',exact=True)
            component.select_option('part-61')
            page.get_by_label('Notas do item',exact=True).fill('Installation detail for the pending product')
            page.get_by_role('button',name='Adicionar',exact=True).click()
            expect(page.get_by_role('alert').filter(has_text='Indica o custo de compra')).to_be_visible()
            page.get_by_label('Custo de compra (€)',exact=False).fill('24,50')
            page.get_by_role('button',name='Adicionar',exact=True).click()
            expect(page.locator('.quote-items-card').get_by_text('Installation detail for the pending product',exact=True)).to_be_visible()
            page.wait_for_function("window.__qa.saves.some(save=>save.p_items.some(item=>item.code==='ORG-061'&&item.unit_cost===24.5))")
            assert page.evaluate('window.__qa.catalogItems[61].price_pending') is True
            page.screenshot(path='.tools.local/quote-composer-desktop.png',full_page=True)
            page.set_viewport_size({'width':390,'height':844})
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
            page.screenshot(path='.tools.local/quote-composer-mobile.png',full_page=True)
            page.close()

            page=start(browser,url)
            page.locator('aside.tercis-sidebar').get_by_role('button',name='Catálogo',exact=True).click()
            page.get_by_role('button',name='Biblioteca de fabricantes',exact=True).click()
            dialog=page.get_by_role('dialog',name='Biblioteca de fabricantes',exact=True)
            expect(dialog.get_by_text(re.compile('894 referências publicadas'))).to_be_visible()
            dialog.get_by_role('searchbox').fill('2CDS251001R0164')
            image=dialog.get_by_role('img',name=re.compile('Fotografia verificada: ABB S201-C16'))
            expect(image).to_be_visible()
            expect(image).to_have_js_property('complete',True)
            assert image.evaluate('(image)=>image.naturalWidth')>=150
            dialog.get_by_role('button',name='Registar componente',exact=True).click()
            expect(dialog.get_by_text(re.compile('ABB-S201-C16 registado'))).to_be_visible()
            saved=page.evaluate('window.__qa.registered')
            assert saved['organization_id']=='org-a' and saved['price_pending'] is True and saved['unit_cost']==0
            assert saved['reference']=='2CDS251001R0164'
            page.screenshot(path='.tools.local/manufacturer-library.png',full_page=True)
            dialog.get_by_role('button',name='Fechar',exact=True).click()
            page.locator('aside.tercis-sidebar').get_by_role('button',name='Clientes',exact=True).click()
            page.evaluate("window.__qa.companies=[{id:'customer',name:'Industrial partner',active:true,sector:'Industrial',city:'Aveiro',tax_id:'123456789',address:'Rua Industrial 25',email:'sales@example.test',phone:'+351234000000',website:'https://example.test',created_at:'2026-11-20'}];window.__qa.changeProfile({full_name:'Reload directory'})")
            page.get_by_role('button',name='Industrial partner',exact=True).click()
            customer=page.get_by_role('dialog',name='Industrial partner',exact=True)
            expect(customer.get_by_text('7 / 7',exact=True)).to_be_visible()
            expect(customer.get_by_text('Rua Industrial 25',exact=True)).to_be_visible()
            page.screenshot(path='.tools.local/company-record-desktop.png',full_page=True)
            assert not errors,errors
        finally:browser.close();server.shutdown();server.server_close()
    print('PASS: quote preview, full tenant catalogue search, pending cost protection, mobile layout, manufacturer registration and expanded company modal')

if __name__=='__main__':main()
