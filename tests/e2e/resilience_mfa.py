import os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

def main():
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  try:
   page=browser.new_page();page.goto(Path('.tools.local/resilience/index.html').resolve().as_uri())
   page.get_by_role('button',name='Terminar sessão',exact=True).click()
   assert page.evaluate('window.__qa.signedOut')
   page.get_by_label('Fator de autenticação',exact=True).select_option('backup')
   page.get_by_placeholder('000000').fill('123456')
   page.get_by_role('button',name='Confirmar código',exact=True).click()
   expect(page.get_by_text('2FA ativo',exact=True)).to_have_count(2)
   # Same actor, different token: a downgraded session must close the app gate.
   page.evaluate('window.__qa.rotateToken()')
   expect(page.get_by_role('button',name='Confirmar código',exact=True)).to_be_visible()
   expect(page.get_by_role('button',name='Testar recuperação',exact=True)).to_have_count(0)
   page.get_by_placeholder('000000').fill('123456')
   page.get_by_role('button',name='Confirmar código',exact=True).click()
   expect(page.get_by_role('button',name='Testar recuperação',exact=True)).to_be_visible()
   assert page.evaluate('window.__qa.verified[0]')=='backup'
   page.get_by_role('button',name='Adicionar outro fator',exact=True).click()
   page.get_by_role('button',name='Cancelar',exact=True).click()
   assert page.evaluate('window.__qa.factors.length')==2
   page.get_by_role('button',name='Adicionar outro fator',exact=True).click()
   page.get_by_placeholder('000000').fill('234567')
   page.get_by_role('button',name='Confirmar 2FA',exact=True).click()
   expect(page.get_by_text('2FA ativo',exact=True)).to_have_count(3)
   page.get_by_role('button',name='Remover fator',exact=True).last.click()
   page.get_by_role('dialog').get_by_role('button',name='Remover fator',exact=True).click()
   expect(page.get_by_text('2FA ativo',exact=True)).to_have_count(2)
   page.evaluate("localStorage.setItem('recovery-control','preserved')")
   page.get_by_role('button',name='Testar recuperação',exact=True).click()
   expect(page.get_by_role('heading',name='Não foi possível apresentar esta página',exact=True)).to_be_visible()
   page.get_by_role('button',name='Voltar a carregar',exact=True).click()
   expect(page.get_by_role('button',name='Terminar sessão',exact=True)).to_be_visible()
   assert page.evaluate("localStorage.getItem('recovery-control')")=='preserved'
   print('PASS: MFA sign-out, backup challenge, enrollment cancellation, multiple factors and render recovery')
  finally:browser.close()

if __name__=='__main__':main()
