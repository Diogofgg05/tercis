"""Reviewed CRM workflows, app confirmations and stale prices using isolated transport."""
import os,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

def main():
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or shutil.which('chromium'),headless=True)
  page=browser.new_page(viewport={'width':1440,'height':1000});errors=[];native=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('dialog',lambda d:(native.append(d.message),d.dismiss()))
  try:
   page.goto(Path('.tools.local/phase30/index.html').resolve().as_uri())
   page.get_by_role('heading',name='Visão geral',exact=True).wait_for()
   page.evaluate("""()=>{const q=window.__qa;q.mfaEnabled=true;q.companies=[{id:'client-main',name:'Cliente principal',tax_id:'501234567',email:'main@example.test',active:true},{id:'client-copy',name:'Cliente duplicado',tax_id:'501234567',email:'copy@example.test',active:true}];q.catalogItems=[{id:'old-cost',code:'OLD-COST',reference:'REF-1',description:'Componente com custo antigo',brand:'WAGO',category:'Conexão',unit:'un',unit_cost:12,supplier:'Fornecedor confirmado',price_pending:false,price_updated_at:'2025-01-01T12:00:00Z',price_review_version:0,specifications:{Polos:'2'}}];q.changeProfile({full_name:'CRM quality'});} """)
   side=page.locator('aside.tercis-sidebar')
   side.get_by_role('button',name='Clientes',exact=True).click()
   page.get_by_role('button',name='Histórico comercial de Cliente principal',exact=True).click()
   page.get_by_role('button',name='Contactos e tarefas',exact=True).last.click()
   page.get_by_role('button',name='Adicionar contacto',exact=True).click()
   contact=page.get_by_role('dialog',name='Contacto comercial',exact=True)
   contact.get_by_label('Nome do contacto',exact=False).fill('Ana Compras')
   contact.get_by_label('Email',exact=True).fill('ana@example.test')
   contact.get_by_role('button',name='Guardar',exact=True).click()
   expect(contact).not_to_be_visible()
   expect(page.locator('.crm-contact-grid')).to_contain_text('Ana Compras')
   page.get_by_role('button',name='Criar tarefa',exact=True).click()
   task=page.get_by_role('dialog',name='Tarefa de acompanhamento',exact=True)
   task.get_by_label('Título da tarefa',exact=False).fill('Telefonar ao cliente')
   task.get_by_label('Data limite',exact=False).fill('2026-01-01')
   task.get_by_label('Prioridade',exact=True).select_option('high')
   task.get_by_role('button',name='Guardar',exact=True).click()
   expect(task).not_to_be_visible()
   expect(page.locator('.crm-task-list')).to_contain_text('Em atraso')
   page.locator('.crm-task-list').get_by_role('button',name='Concluir',exact=True).click()
   page.get_by_role('button',name='Concluídas',exact=True).click()
   expect(page.locator('.crm-task-list')).to_contain_text('Concluída')
   page.screenshot(path='.tools.local/crm-quality-desktop.png',full_page=True)
   page.set_viewport_size({'width':390,'height':844})
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
   page.screenshot(path='.tools.local/crm-quality-mobile.png',full_page=True)
   page.set_viewport_size({'width':1440,'height':1000})
   page.get_by_role('button',name='Juntar duplicado',exact=True).click()
   merge=page.get_by_role('dialog',name='Juntar clientes com revisão',exact=True)
   merge.get_by_role('button',name='Cliente duplicado',exact=False).click()
   expect(merge.get_by_role('button',name='Juntar fichas',exact=True)).to_be_disabled()
   merge.get_by_label('Revi os campos',exact=False).check()
   merge.get_by_role('button',name='Juntar fichas',exact=True).click()
   expect(merge).not_to_be_visible()
   assert page.evaluate('window.__qa.mergeReceipt.id')=='client-main'
   page.keyboard.press('Escape')
   side.get_by_role('button',name='Catálogo',exact=True).click()
   page.get_by_role('button',name='Confirmar custo atual',exact=True).click()
   review=page.get_by_role('dialog',name='Confirmar o custo de compra atual?',exact=True)
   review.get_by_role('button',name='Confirmar custo atual',exact=True).click()
   expect(review).not_to_be_visible()
   assert page.evaluate('window.__qa.catalogItems[0].unit_cost')==12
   assert page.evaluate('window.__qa.catalogItems[0].price_review_version')==1
   side.get_by_role('button',name='Definições',exact=True).click()
   page.get_by_role('button',name='Segurança',exact=False).click()
   page.get_by_role('button',name='Desativar 2FA',exact=True).click()
   mfa=page.get_by_role('dialog',name='Desativar autenticação de dois fatores?',exact=True)
   mfa.get_by_role('button',name='Cancelar',exact=True).click()
   assert page.evaluate('window.__qa.unenrollCalls??0')==0
   page.get_by_role('button',name='Desativar 2FA',exact=True).click()
   page.evaluate('window.__qa.failMfa=true')
   mfa.get_by_role('button',name='Desativar 2FA',exact=True).click()
   expect(mfa.get_by_role('alert')).to_contain_text('Falha de teste 2FA')
   expect(mfa).to_be_visible()
   page.evaluate('window.__qa.failMfa=false')
   mfa.get_by_role('button',name='Desativar 2FA',exact=True).click()
   expect(mfa).not_to_be_visible()
   assert page.evaluate('window.__qa.unenrollCalls')==2
   page.get_by_role('button',name='O meu perfil',exact=False).click()
   page.get_by_label('Nome completo',exact=False).fill('Nome alterado por guardar')
   side.get_by_role('button',name='Clientes',exact=True).click()
   discard=page.get_by_role('dialog',name='Descartar alterações por guardar?',exact=True)
   discard.get_by_role('button',name='Cancelar',exact=True).click()
   expect(page.get_by_label('Nome completo',exact=False)).to_have_value('Nome alterado por guardar')
   side.get_by_role('button',name='Clientes',exact=True).click()
   discard.get_by_role('button',name='Descartar e continuar',exact=True).click()
   expect(discard).not_to_be_visible()
   expect(page.get_by_role('button',name='Novo cliente',exact=True)).to_be_visible()
   assert not native,native
   assert not errors,errors
   print('PASS: contacts, follow-ups, reviewed merge, mobile, cost revalidation and custom 2FA confirmation; no native dialogs or JS errors')
  finally:browser.close()
if __name__=='__main__':main()

