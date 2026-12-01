"""Read-only consultation, fresh data, cancellation, retry, nesting and mobile."""
import os,re
from playwright.sync_api import sync_playwright,expect
from recovery_pagination_phase30 import start

def seed(page):
    page.evaluate("""() => {
      window.__qa.withBudgets=true;window.__qa.noNotes=true;
      window.__qa.saved['quote-a']={id:'quote-a',ref:'QUOTE-A',name:'Complete authorized quote',status:'rascunho',version:10,organization_id:'org-a',created_by:'00000000-0000-4000-8000-000000000001',company_id:'customer',date:'2026-11-18',valid_until:'2026-12-18',client_contact:'Technical contact',client_email:'buyer@example.test',sector:'Eletricidade',notes:'Commercial context',tax_rate:23,include_tax:true,company:{id:'customer',name:'Industrial customer',tax_id:'123456789',address:'Rua Industrial 25',city:'Aveiro',email:'buyer@example.test'},budget_items:Array.from({length:72},(_,i)=>({id:'line-'+i,code:'CODE-'+i,description:'Full document line '+i,quantity:2,unit:'un',unit_cost:10,margin:30,discount:0,sort_order:i}))};
      window.__qa.changeProfile({full_name:'Reload complete quote'});
    }""")

def notes(page):
    page.locator('aside.tercis-sidebar').get_by_role('button',name='Mensagens',exact=True).click()
    page.get_by_role('button',name='Notas de orçamentos',exact=True).click()
    expect(page.get_by_role('heading',name='Contexto da proposta',exact=True)).to_be_visible()

def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ['TERCIS_BROWSER'],headless=True)
        try:
            page=start(browser);seed(page);notes(page)
            page.evaluate('window.__qa.holdQuote=true')
            page.get_by_role('button',name='Consultar orçamento',exact=True).click()
            expect(page.get_by_role('dialog',name='Consultar orçamento',exact=True)).to_be_visible()
            page.wait_for_function('window.__qa.quoteResolvers.length===1')
            page.get_by_role('button',name='Fechar consulta',exact=True).click()
            page.get_by_role('button',name='Consultar orçamento',exact=True).click()
            page.wait_for_function('window.__qa.quoteResolvers.length===2')
            page.evaluate('window.__qa.quoteResolvers.shift()()')
            expect(page.get_by_role('dialog').get_by_text('A consultar o orçamento completo…',exact=True)).to_be_visible()
            page.evaluate('window.__qa.holdQuote=false;window.__qa.quoteResolvers.shift()()')
            dialog=page.get_by_role('dialog',name='Orçamento QUOTE-A',exact=True)
            expect(dialog.get_by_role('heading',name='Complete authorized quote',exact=True)).to_be_visible()
            expect(dialog.locator('table tbody tr')).to_have_count(72)
            expect(dialog.get_by_text('Technical contact',exact=True)).to_be_visible()
            expect(dialog.get_by_text('Rua Industrial 25',exact=True)).to_be_visible()
            expect(dialog.get_by_text('Commercial context',exact=True)).to_be_visible()
            expect(dialog.get_by_role('heading',name='Fluxo de aprovação')).to_have_count(0)
            expect(dialog.locator('input[type="file"]')).to_have_count(0)
            expect(page.get_by_placeholder('Ex.: Quadro geral de baixa tensão')).to_have_count(0)
            page.screenshot(path='.tools.local/complete-quote-modal-desktop.png',full_page=True)
            page.keyboard.press('Escape');expect(page.get_by_role('dialog')).to_have_count(0)
            page.evaluate('window.__qa.failQuotes=true')
            page.get_by_role('button',name='Consultar orçamento',exact=True).click()
            expect(page.get_by_role('dialog').get_by_role('alert')).to_be_visible()
            expect(page.get_by_role('dialog').get_by_role('button',name='Exportar PDF')).to_be_disabled()
            page.evaluate('window.__qa.failQuotes=false')
            page.get_by_role('button',name='Tentar novamente',exact=True).click()
            expect(page.get_by_role('dialog',name='Orçamento QUOTE-A',exact=True)).to_be_visible()
            page.set_viewport_size({'width':390,'height':844})
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
            page.screenshot(path='.tools.local/complete-quote-modal-mobile.png',full_page=True)
            page.evaluate("window.__qa.changeProfile({role:'client',collaborator_type:'client',organization_id:'org-b'})")
            expect(page.get_by_role('dialog')).to_have_count(0)
            assert page.evaluate('window.__qa.saves.length')==0
            page.close()

            page=start(browser);seed(page)
            page.evaluate("window.__qa.companies=[{id:'customer',name:'Industrial customer',active:true,created_at:'2026-11-18'}];window.__qa.companyBudgets.customer=[{id:'quote-a',ref:'QUOTE-A',name:'Cached history header',status:'rascunho',date:'2026-11-18',include_tax:false,tax_rate:0,budget_items:[]}];window.__qa.changeProfile({full_name:'Reload customer'})")
            page.locator('aside.tercis-sidebar').get_by_role('button',name='Clientes',exact=True).click()
            page.get_by_role('button',name='Industrial customer',exact=True).click()
            parent=page.get_by_role('dialog',name='Industrial customer',exact=True)
            parent.get_by_role('button',name=re.compile(r'^Orçamentos \(')).click()
            parent.get_by_role('button',name='Consultar orçamento',exact=True).click()
            expect(page.get_by_role('dialog',name='Orçamento QUOTE-A',exact=True).locator('table tbody tr')).to_have_count(72)
            page.keyboard.press('Escape');expect(parent).to_be_visible()
            expect(parent.get_by_role('button',name='Consultar orçamento',exact=True)).to_be_focused()
            parent.get_by_role('button',name='Fechar',exact=True).click()
            page.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click()
            page.get_by_role('button',name='Mais ações de QUOTE-A',exact=True).click()
            page.get_by_role('menuitem',name='Consultar QUOTE-A',exact=True).click()
            expect(page.get_by_role('dialog',name='Orçamento QUOTE-A',exact=True).locator('table tbody tr')).to_have_count(72)
            page.get_by_role('button',name='Fechar consulta',exact=True).click()
            page.get_by_role('button',name='Abrir QUOTE-A',exact=True).click()
            expect(page.get_by_placeholder('Ex.: Quadro geral de baixa tensão')).to_have_value('Complete authorized quote')
        finally:browser.close()
    print('PASS: complete 72-line read-only modal, fresh data, stale cancellation, retry, mobile, scope reset, nested focus and separate editor')

if __name__=='__main__':main()
