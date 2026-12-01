"""Customer review and catalog costs against the real React UI and isolated transport."""
import os,shutil,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

def main():
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or shutil.which('chromium'),headless=True)
  try:
   page=browser.new_page(viewport={'width':1440,'height':1000})
   errors=[];native=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.on('dialog',lambda d:(native.append(d.message),d.dismiss()))
   page.goto(Path('.tools.local/phase30/index.html').resolve().as_uri())
   page.get_by_role('heading',name='Visão geral',exact=True).wait_for()
   page.evaluate("""() => {
    window.__qa.companies=[{id:'client-existing',name:'Cliente existente',tax_id:'501234567',email:'sales@example.test',phone:'+351234567890',active:true}];
    window.__qa.catalogItems=Array.from({length:24},(_,i)=>({id:'part-'+i,code:'PART-'+String(i).padStart(2,'0'),description:'Componente '+i,reference:'REF-'+i,brand:'ABB',category:'Proteção',unit:'un',unit_cost:i===23?0:12,price_pending:i===23,supplier:i>=22?'Supplier Alpha':'Supplier Beta',price_updated_at:i===23?null:'2026-11-20T12:00:00Z'}));
    window.__qa.changeProfile({full_name:'CRM filter test'});
   }""")
   page.locator('aside.tercis-sidebar').get_by_role('button',name='Clientes',exact=True).click()
   page.get_by_role('button',name='Novo cliente',exact=True).click()
   form=page.get_by_role('dialog',name='Novo cliente',exact=True)
   form.get_by_label('Nome da empresa',exact=False).fill('Possível repetido')
   form.get_by_label('NIF / identificação fiscal',exact=True).fill('PT 501.234.567')
   expect(form.get_by_role('region',name='Possíveis clientes repetidos')).to_contain_text('Mesmo NIF')
   form.get_by_role('button',name='Cancelar',exact=True).click()
   discard=page.get_by_role('dialog',name='Descartar alterações do cliente?',exact=True)
   discard.get_by_role('button',name='Cancelar',exact=True).click()
   expect(form.get_by_label('Nome da empresa',exact=False)).to_have_value('Possível repetido')
   form.get_by_role('button',name='Guardar cliente',exact=True).click()
   review=page.get_by_role('dialog',name='Rever possível cliente repetido',exact=True)
   expect(review).to_be_visible()
   assert page.evaluate('(window.__qa.companyWrites??[]).length')==0
   review.get_by_role('button',name='Voltar à edição',exact=True).click()
   form.get_by_role('region',name='Possíveis clientes repetidos').get_by_role('button').click()
   discard.get_by_role('button',name='Descartar e abrir ficha',exact=True).click()
   quick=page.locator('.company-quick-actions')
   expect(quick.locator('a[href="mailto:sales@example.test"]')).to_be_visible()
   expect(quick.locator('a[href="tel:+351234567890"]')).to_be_visible()
   page.get_by_role('dialog').get_by_role('button',name=re.compile(r'^Orçamentos \(')).click()
   page.screenshot(path='.tools.local/crm-contacts.png',full_page=True)
   page.keyboard.press('Escape')
   page.get_by_role('button',name='Novo cliente',exact=True).click()
   form.get_by_label('Nome da empresa',exact=False).fill('Cliente distinto')
   form.get_by_label('Email comercial',exact=True).fill('distinct@example.test')
   form.get_by_role('button',name='Guardar cliente',exact=True).click()
   expect(form).not_to_be_visible()
   assert page.evaluate('window.__qa.companyWrites.length')==1
   page.locator('aside.tercis-sidebar').get_by_role('button',name='Catálogo',exact=True).click()
   page.get_by_role('button',name='Lista de componentes',exact=True).click()
   page.get_by_role('button',name='Fornecedor e custo',exact=False).click()
   supplier=page.get_by_role('searchbox',name='Filtrar por fornecedor',exact=True)
   supplier.fill('Alpha')
   expect(page.locator('tbody tr')).to_have_count(2)
   expect(page.locator('tbody')).to_contain_text('Por confirmar')
   expect(page.locator('tbody')).to_contain_text('Custo confirmado')
   page.get_by_label('Estado do custo',exact=True).select_option('pending')
   expect(page.locator('tbody tr')).to_have_count(1)
   expect(page.locator('tbody')).to_contain_text('PART-23')
   assert '0,00' not in page.locator('tbody').inner_text()
   page.get_by_label('Estado do custo',exact=True).select_option('confirmed')
   page.get_by_label('Preço atualizado desde',exact=True).fill('2026-11-20')
   page.get_by_label('Preço atualizado até',exact=True).fill('2026-11-20')
   expect(page.locator('tbody tr')).to_have_count(1)
   expect(page.locator('tbody')).to_contain_text('PART-22')
   page.screenshot(path='.tools.local/crm-catalog-filters.png',full_page=True)
   page.locator('tbody').get_by_role('button',name='Ver ficha',exact=True).click()
   page.get_by_role('button',name='Editar artigo e custo',exact=True).click()
   editor=page.get_by_role('dialog',name='Editar artigo',exact=True)
   cost=editor.get_by_label('Custo unitário (€)',exact=False)
   cost.fill('12,50')
   editor.get_by_role('button',name='Cancelar',exact=True).click()
   confirm=page.get_by_role('dialog',name='Descartar alterações do artigo?',exact=True)
   confirm.get_by_role('button',name='Cancelar',exact=True).click()
   expect(cost).to_have_value('12,50')
   cost.fill('')
   editor.get_by_role('button',name='Guardar artigo',exact=True).click()
   expect(editor.get_by_role('alert')).to_be_visible()
   cost.fill('12,50')
   editor.get_by_role('button',name='Adicionar característica',exact=True).click()
   editor.get_by_label('Característica 1',exact=True).fill('Tensão da bobina')
   editor.get_by_label('Valor da característica 1',exact=True).fill('24 V DC')
   editor.get_by_role('button',name='Adicionar característica',exact=True).click()
   editor.get_by_label('Característica 2',exact=True).fill('Tensão da bobina')
   editor.get_by_label('Valor da característica 2',exact=True).fill('230 V AC')
   editor.get_by_role('button',name='Guardar artigo',exact=True).click()
   expect(editor.get_by_role('alert')).to_be_visible()
   editor.get_by_label('Remover característica 2',exact=True).click()
   editor.get_by_role('button',name='Guardar artigo',exact=True).click()
   expect(editor).not_to_be_visible()
   assert page.evaluate('window.__qa.catalogItems.find(i=>i.id==="part-22").unit_cost')==12.5
   assert page.evaluate('window.__qa.catalogItems.find(i=>i.id==="part-22").specifications["Tensão da bobina"]')=='24 V DC'
   page.get_by_label('Preço atualizado desde',exact=True).fill('2026-11-22')
   page.get_by_label('Preço atualizado até',exact=True).fill('2026-11-20')
   expect(page.get_by_role('alert').filter(has_text='data')).to_be_visible()
   for width in [390,320]:
    page.set_viewport_size({'width':width,'height':844})
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    page.screenshot(path=f'.tools.local/crm-catalog-mobile-{width}.png',full_page=True)
   assert not native,native
   assert not errors,errors
  finally:browser.close()
 print('PASS: duplicate review, discard preservation, client contact/history links, server filters beyond page one, pending costs, comma decimals, invalid dates and mobile layout')

if __name__=='__main__':main()
