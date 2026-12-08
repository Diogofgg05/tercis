"""Real editor with controlled backend: automatic save, customer data and pending costs."""
import os
from playwright.sync_api import sync_playwright, expect
from recovery_pagination_phase30 import start, new_draft, backups


def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ['TERCIS_BROWSER'],headless=True)
        try:
            page=start(browser)
            errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
            customer={'id':'customer-full','name':'Industrial customer','email':'purchase@example.test','phone':'+351 234 000 000','tax_id':'PT500000000','address':'Rua Industrial 25','city':'Aveiro','country':'Portugal','website':'https://example.test','sector':'Industrial','notes':'Private customer record','active':True,'created_at':'2026-11-20T12:00:00Z'}
            page.evaluate("customer=>{localStorage.setItem('tercis:autosave','false');window.__qa.companies=[customer];window.__qa.catalogItems=[{id:'pending-product',code:'PENDING-1',description:'Industrial product',reference:'PART-1',brand:'Manufacturer',category:'Components',unit:'un',unit_cost:0,price_pending:true}];window.__qa.changeProfile({full_name:'Reload full customer'});}",customer)
            new_draft(page,'Automatic quote with pending product')
            expect(page.get_by_label('Guardar rascunho automaticamente')).to_have_count(0)
            page.get_by_role('combobox',name='Selecionar cliente',exact=True).select_option(customer['id'])
            recovered=backups(page)[0]['budget']
            # Recovery stores the customer relation, not a duplicate customer record.
            assert recovered['company_id']==customer['id'] and recovered['client_email']==customer['email']
            details=page.get_by_label('Dados do cliente selecionado')
            for value in [customer['phone'],customer['tax_id'],customer['email']]:
                expect(details.get_by_text(value,exact=True)).to_be_visible()
            page.get_by_label('Nome legal do emitente').fill('Issuer for local test')
            page.screenshot(path='.tools.local/refined-quote-data-1440.png',full_page=True)
            alignment=page.evaluate("""() => {
              const a=document.querySelector('.quote-commercial-fields').getBoundingClientRect();
              const b=document.querySelector('.quote-internal-notes').getBoundingClientRect();
              return {top:Math.abs(a.top-b.top),bottom:Math.abs(a.bottom-b.bottom)};
            }""")
            assert alignment['top']<=1 and alignment['bottom']<=1,alignment
            page.get_by_role('button',name='Itens',exact=True).click()
            expect(page.get_by_role('heading',name='Notas do item',exact=True)).to_be_visible()
            page.get_by_label('Componente do catálogo',exact=True).select_option('pending-product')
            note=page.get_by_label('Notas do item',exact=True)
            assert note.evaluate('element=>Boolean(element.closest(".quote-item-notes-card"))')
            note.fill('Mount inside panel; include labels')
            page.get_by_role('button',name='Adicionar',exact=True).click()
            expect(page.get_by_role('alert').filter(has_text='Indica o custo de compra')).to_be_visible()
            page.get_by_label('Custo de compra (€)',exact=False).fill('18,75')
            page.get_by_role('button',name='Adicionar',exact=True).click()
            expect(page.locator('.quote-items-card').get_by_text('Mount inside panel; include labels',exact=True)).to_be_visible()
            expect(note).to_have_value('')
            # No manual save click. An old disabled preference cannot turn saving off.
            page.wait_for_function("window.__qa.saves.some(save=>save.p_items.some(item=>item.code==='PENDING-1'&&item.unit_cost===18.75&&item.notes==='Mount inside panel; include labels'))")
            saved=page.evaluate('window.__qa.saves.at(-1)')
            assert saved['p_budget']['client_email']==customer['email']
            assert page.evaluate('window.__qa.catalogItems[0].price_pending') is True
            for width in [1440,820,390,320]:
                page.set_viewport_size({'width':width,'height':1000 if width>600 else 844})
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
                page.screenshot(path=f'.tools.local/refined-quote-items-{width}.png',full_page=True)
            page.set_viewport_size({'width':1440,'height':1000})
            page.get_by_role('button',name='Dados',exact=True).click()
            page.get_by_label('NIF / VAT do emitente',exact=True).fill('PT500000001')
            page.get_by_label('Morada do emitente',exact=True).fill('Aveiro')
            page.get_by_label('Condições de pagamento',exact=True).fill('30 dias')
            state=page.get_by_role('button',name='Submeter para aprovação',exact=True)
            expect(state).to_be_enabled(timeout=15000)
            state.click()
            dialog=page.get_by_role('dialog',name='Confirmar alteração de estado',exact=True)
            expect(dialog).to_be_visible()
            dialog.get_by_role('button',name='Confirmar estado',exact=True).click()
            expect(page.get_by_role('heading',name='Fluxo de aprovação',exact=True)).to_be_visible()
            expect(page.get_by_placeholder('Ex.: Quadro geral de baixa tensão')).to_have_count(0)
            assert page.get_by_role('button',name='Aplicar',exact=True).count()==0
            assert not errors,errors
        finally:
            browser.close()
    print('PASS: autosave always active, complete selected customer, aligned cards, explicit pending cost and saved item note, reviewed submission, 320–1440px')


if __name__=='__main__':
    main()
