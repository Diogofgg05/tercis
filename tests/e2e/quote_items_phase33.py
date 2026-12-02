"""Item workflow and content-sized, bounded panels in the production editor."""
import os
from playwright.sync_api import sync_playwright, expect
from recovery_pagination_phase30 import start, new_draft


def check_panels(page, width):
    page.set_viewport_size({'width': width, 'height': 1000 if width > 600 else 844})
    sizes=page.evaluate("""() => {
      const box=selector=>document.querySelector(selector).getBoundingClientRect();
      const picker=box('.quote-component-select'), search=box('.quote-item-picker input[type="search"]');
      const note=box('.quote-item-notes-card textarea');
      const list=box('.quote-items-scroll, .quote-items-empty');
      const items=box('.quote-items-card'), notes=box('.quote-item-notes-card');
      const entry=box('.quote-item-entry'), finance=box('.quote-financial-summary');
      return {picker:picker.height,search:search.height,note:note.height,list:list.height,
        items:items.height,notes:notes.height,gap:items.top-entry.bottom,
        notesContained:notes.top>=finance.top&&notes.bottom<=finance.bottom&&notes.left>=finance.left&&notes.right<=finance.right,
        overflow:document.documentElement.scrollWidth>innerWidth+1};
    }""")
    sizes['width']=width
    assert sizes['picker']==sizes['search'],sizes
    # Notes remain compact; the item list grows with its own content.
    assert 72<=sizes['note']<=180 and sizes['list']<=460,sizes
    assert not sizes['overflow'],sizes
    assert 8 <= sizes['gap'] <= 20,sizes
    assert sizes['notesContained'],sizes


def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ['TERCIS_BROWSER'],headless=True)
        try:
            page=start(browser)
            errors=[]
            page.on('pageerror',lambda error:errors.append(str(error)))
            page.evaluate("""window.__qa.catalogItems=Array.from({length:40},(_,i)=>({
              id:'part-'+i,code:'PART-'+i,description:'Componente industrial '+i,
              category:i===0?'constructor':i===1?'__proto__':'Componentes',
              reference:'REF-'+i,unit:'un',unit_cost:24.5,price_pending:i===39}))""")
            new_draft(page,'Itens com painéis iguais')
            page.get_by_role('button',name='Itens',exact=True).click()
            picker=page.get_by_role('combobox',name='Componente do catálogo',exact=True)
            expect(picker).to_be_enabled()
            expect(picker.get_by_role('option')).to_have_count(41)
            expect(page.locator('.quote-catalog-controls,.quote-catalog-count')).to_have_count(0)
            check_panels(page,1440)
            # Exercise the actual popup: choosing an option closes it so the
            # very next click adds the selected product without dismissing a menu.
            picker.click()
            page.locator('[data-tercis-select-popup] input').wait_for()
            page.keyboard.press('ArrowDown')
            page.keyboard.press('Enter')
            expect(picker).to_have_value('part-0')
            page.get_by_role('button',name='Adicionar',exact=True).click()
            expect(page.locator('.quote-items-card tbody tr')).to_have_count(1)
            page.get_by_role('button',name='Remover Componente industrial 0',exact=True).click()
            expect(page.locator('.quote-items-card tbody tr')).to_have_count(0)
            picker.click()
            page.keyboard.press('Escape')
            page.get_by_label('Notas do item',exact=True).click()
            expect(page.get_by_label('Notas do item',exact=True)).to_be_focused()
            picker.click()
            page.get_by_label('Notas do item',exact=True).click()
            expect(page.get_by_label('Notas do item',exact=True)).to_be_focused()

            note=page.get_by_label('Notas do item',exact=True)
            long_note='Montagem no quadro e identificação dos circuitos.\n'*24
            note.fill(long_note)
            assert note.evaluate('element=>getComputedStyle(element).resize')=='none'
            assert note.evaluate('element=>element.scrollHeight>element.clientHeight')
            picker.select_option('part-39')
            cost=page.get_by_label('Custo de compra (€)',exact=False)
            cost.fill('abc')
            page.get_by_role('button',name='Adicionar',exact=True).click()
            expect(page.get_by_role('alert').filter(has_text='Indica o custo de compra')).to_be_visible()
            expect(note).to_have_value(long_note)
            cost.fill('19,95')
            page.get_by_label('Acréscimo sobre custo (%)',exact=True).fill('12.5')
            page.get_by_label('Desconto (%)',exact=True).fill('7.5')
            page.get_by_label('Quantidade do novo item',exact=True).fill('1,25')
            page.get_by_label('Quantidade do novo item',exact=True).press('Tab')
            expect(page.locator('.quote-item-price')).to_contain_text('25,95')
            page.get_by_role('button',name='Adicionar',exact=True).click()
            expect(note).to_have_value('')
            for index in range(7):
                picker.select_option('part-'+str(index))
                page.get_by_role('button',name='Adicionar',exact=True).click()
            added=page.get_by_role('region',name='Itens do orçamento',exact=True)
            expect(added.locator('tbody tr')).to_have_count(8)
            assert added.evaluate('element=>element.scrollHeight>element.clientHeight')
            quantity=page.get_by_label('Quantidade de Componente industrial 6',exact=True)
            quantity.fill('2,5')
            quantity.press('Tab')
            expect(quantity).to_have_value('2.5')
            page.get_by_role('button',name='Remover Componente industrial 2',exact=True).click()
            expect(added.locator('tbody tr')).to_have_count(7)
            page.wait_for_function("""() => {
              const items=window.__qa.saves.at(-1)?.p_items;
              return items?.length===7 && !items.some(item=>item.code==='PART-2') &&
                items.some(item=>item.code==='PART-6'&&item.quantity===2.5) &&
                items.some(item=>item.code==='PART-39'&&item.quantity===1.25&&item.unit_cost===19.95&&item.notes.includes('Montagem'));
            }""")

            search=page.get_by_role('searchbox',name='Pesquisar artigos no servidor',exact=True)
            search.fill('artigo-inexistente')
            expect(picker).to_have_attribute('aria-busy','true')
            expect(picker.get_by_role('option',name='Nenhum artigo encontrado',exact=True)).to_have_count(0)
            expect(picker.get_by_role('option',name='Nenhum artigo encontrado',exact=True)).to_have_count(1)
            expect(picker).to_be_disabled()
            check_panels(page,1440)
            search.fill('')
            expect(picker).to_be_enabled()
            expect(picker.get_by_role('option')).to_have_count(41)
            picker.select_option('part-0')
            for width in [1440,1024,901,820,600,520,390,320]:
                check_panels(page,width)
                if width in [1440,390]:
                    added.evaluate('element=>{element.scrollTop=0}')
                    page.screenshot(path=f'.tools.local/quote-items-compact-{width}.png',full_page=True)
            assert not errors,errors
        finally:
            browser.close()
    print('PASS: closing component dropdown, compact content-sized item/note panels, category names, search states, decimal costs and quantities, notes, removal and automatic save at 320–1440px')


if __name__=='__main__':
    main()
