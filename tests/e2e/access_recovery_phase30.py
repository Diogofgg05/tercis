"""Real AuthProvider/recovery form and chat storage, with controlled transport only."""
import os,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from module_integration_phase30 import start
from recovery_pagination_phase30 import new_draft
def contacts(page):
    page.evaluate("window.__qa.contacts=[{id:'peer',full_name:'Draft recipient',organization_name:'Own organization',external:false}]")
    page.locator('aside.tercis-sidebar').get_by_role('button',name='Mensagens',exact=True).click()
    page.get_by_role('button').filter(has_text='Draft recipient').click()
    return page.get_by_label('Mensagem',exact=True)
def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ['TERCIS_BROWSER'],headless=True)
        errors=[];browser.on('page',lambda page:page.on('pageerror',lambda error:errors.append(str(error))))
        try:
            page=start(browser);field=contacts(page);field.fill('Recover this unsent message')
            page.locator('aside.tercis-sidebar').get_by_role('button',name='Clientes',exact=True).click()
            field=contacts(page);expect(field).to_have_value('Recover this unsent message')
            page.reload();field=contacts(page);expect(field).to_have_value('Recover this unsent message')
            page.evaluate("window.__qa.changeProfile({organization_id:'org-b'})")
            field=contacts(page);expect(field).to_have_value('')
            page.evaluate("() => {Storage.prototype.setItem=function(){throw new DOMException('Quota exceeded','QuotaExceededError')}}")
            field.fill('Keep this text while storage fails')
            expect(page.get_by_role('alert').filter(has_text='cópia local')).to_be_visible()
            page.once('dialog',lambda dialog:dialog.dismiss())
            page.locator('aside.tercis-sidebar').get_by_role('button',name='Clientes',exact=True).click()
            expect(field).to_have_value('Keep this text while storage fails')
            page.once('dialog',lambda dialog:dialog.accept());page.close()
            page=browser.new_page();page.goto(Path('.tools.local/phase30-session/index.html').resolve().as_uri())
            expect(page.get_by_test_id('loading')).to_have_text('ready')
            page.evaluate("window.__authQA.recover('pending-account')")
            expect(page.get_by_role('heading',name='Definir nova palavra-passe')).to_be_visible()
            page.get_by_label('Nova palavra-passe',exact=True).fill('long-enough-password')
            page.get_by_label('Confirmar palavra-passe',exact=True).fill('different-password')
            page.get_by_role('button',name='Guardar nova palavra-passe').click()
            expect(page.get_by_role('alert')).to_contain_text('não coincidem')
            assert page.evaluate('window.__authQA.passwordUpdates??0')==0
            page.get_by_label('Confirmar palavra-passe',exact=True).fill('long-enough-password')
            page.evaluate('window.__authQA.passwordFails=true')
            page.get_by_role('button',name='Guardar nova palavra-passe').click()
            expect(page.get_by_role('alert')).to_contain_text('Recovery rejected')
            page.evaluate('window.__authQA.passwordFails=false')
            page.get_by_role('button',name='Guardar nova palavra-passe').click()
            expect(page.get_by_role('status')).to_contain_text('Palavra-passe atualizada')
            page.get_by_role('button',name='Continuar para a conta').click()
            expect(page.get_by_test_id('loading')).to_have_text('loading')
            expect(page.get_by_test_id('identity')).to_have_text('none')
            page.close()
            page=start(browser);page.evaluate('window.__qa.noCommercialRpc=true')
            new_draft(page,'Legacy-compatible draft')
            page.get_by_role('button',name='Guardar',exact=True).click()
            expect(page.get_by_text(re.compile('^Guardado .s'))).to_be_visible()
            assert page.evaluate('window.__qa.saves.length')==1
            page.get_by_label('Notas públicas da proposta').fill('New terms requiring the commercial migration')
            page.get_by_role('button',name='Guardar',exact=True).click()
            expect(page.get_by_role('alert').filter(has_text='ainda não está disponível').first).to_be_visible()
            assert page.evaluate('window.__qa.saves.length')==1,'Commercial fields must never be silently discarded through the old RPC'
            assert errors==[],errors
        finally:browser.close()
    print('PASS scoped chat drafts across navigation/reload, quota failure guard and real AuthProvider recovery event before profile approval')
if __name__=='__main__':main()
