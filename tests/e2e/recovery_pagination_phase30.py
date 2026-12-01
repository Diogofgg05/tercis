"""Real React and localStorage; controlled Supabase responses, no remote writes."""
import os
import re
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

NAME='Ex.: Quadro geral de baixa tensão'
def start(browser,context=None):
    page=context.new_page() if context else browser.new_page(viewport={'width':1440,'height':1000})
    page.on('dialog',lambda dialog:dialog.accept())
    page.goto(Path('.tools.local/phase30/index.html').resolve().as_uri())
    page.get_by_role('heading',name='Visão geral',exact=True).wait_for()
    return page

def backups(page):
    return page.evaluate("Object.keys(localStorage).filter(key=>key.startsWith('tercis:recovery:v1:')).map(key=>JSON.parse(localStorage[key]))")

def new_draft(page,title):
    page.get_by_role('button',name='Novo orçamento').first.click()
    page.get_by_placeholder(NAME).fill(title)

def recover_dialog(page):
    page.get_by_role('button',name=re.compile('^Notificações')).click()
    page.get_by_role('button',name=re.compile('^Recuperar rascunhos')).click()
    dialog=page.get_by_role('dialog',name='Recuperar trabalho não guardado',exact=True)
    dialog.get_by_role('button',name='Verificar e recuperar',exact=True).first.click()
    return dialog

def main():
    executable=os.environ.get('TERCIS_BROWSER') or shutil.which('google-chrome') or shutil.which('chromium')
    assert executable,'Set TERCIS_BROWSER'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=executable,headless=True,args=['--no-sandbox'])
        errors=[];browser.on('page',lambda page:page.on('pageerror',lambda error:errors.append(str(error))))
        try:
            page=start(browser);new_draft(page,'Recover after reload')
            assert len(backups(page))==1
            page.reload();recover_dialog(page).get_by_role('button',name='Recuperar no editor',exact=True).click()
            expect(page.get_by_placeholder(NAME)).to_have_value('Recover after reload')
            page.wait_for_timeout(2100)
            assert page.evaluate('window.__qa.saves.length')==0,'Recovery must pause autosave'
            page.get_by_role('button',name='Guardar',exact=True).click()
            expect(page.get_by_text(re.compile('^Guardado às'))).to_be_visible()
            assert backups(page)==[]
            page.close()

            page=start(browser);new_draft(page,'Work before permission and company change')
            page.evaluate("window.__qa.changeProfile({role:'client',collaborator_type:'client',organization_id:'org-b'})")
            expect(page.get_by_role('button',name=re.compile('^Recuperar rascunhos'))).to_have_count(0)
            assert len(backups(page))==1
            page.evaluate("window.__qa.changeProfile({role:'company_admin',collaborator_type:'internal',organization_id:'org-a'})")
            recover_dialog(page).get_by_role('button',name='Recuperar no editor',exact=True).click()
            expect(page.get_by_placeholder(NAME)).to_have_value('Work before permission and company change')
            assert page.evaluate('window.__qa.saves.length')==0
            page.close()

            context=browser.new_context(viewport={'width':1440,'height':1000})
            first=start(browser,context);new_draft(first,'Work in first tab')
            second=start(browser,context);new_draft(second,'Work in second tab')
            assert {row['budget']['name'] for row in backups(first)}=={'Work in first tab','Work in second tab'}
            first.get_by_role('button',name='Guardar',exact=True).click()
            expect(first.get_by_text(re.compile('^Guardado às'))).to_be_visible()
            assert [row['budget']['name'] for row in backups(second)]==['Work in second tab']
            context.close()

            page=start(browser);new_draft(page,'Before delayed confirmation')
            page.evaluate('window.__qa.holdSave=true')
            page.get_by_role('button',name='Guardar',exact=True).click()
            page.wait_for_function('window.__qa.saveResolvers.length===1')
            page.evaluate("()=>{const original=Storage.prototype.setItem;let fail=true;Storage.prototype.setItem=function(key,value){if(fail&&String(key).startsWith('tercis:recovery:')){fail=false;throw new DOMException('Quota exceeded','QuotaExceededError');}return original.call(this,key,value);};}")
            page.get_by_placeholder(NAME).fill('New edits during delayed save')
            page.get_by_role('button',name=re.compile('^Notificações')).click()
            expect(page.get_by_role('dialog',name='Notificações',exact=True).get_by_text(re.compile('Não foi possível guardar a cópia de recuperação'))).to_be_visible()
            page.get_by_role('dialog',name='Notificações',exact=True).get_by_role('button',name='Fechar janela',exact=True).click()
            page.evaluate('window.__qa.saveResolvers.shift()()')
            expect(page.get_by_text('Alterações por guardar',exact=True)).to_be_visible()
            page.wait_for_function("Object.keys(localStorage).filter(key=>key.startsWith('tercis:recovery:')).some(key=>JSON.parse(localStorage[key]).baseVersion===1)")
            assert backups(page)[0]['budget']['name']=='New edits during delayed save'
            page.evaluate('window.__qa.holdSave=false')
            page.get_by_role('button',name='Guardar',exact=True).click()
            expect(page.get_by_text(re.compile('^Guardado às'))).to_be_visible()
            assert backups(page)==[]
            assert page.evaluate('window.__qa.saves[1].p_budget.version')==1
            page.close()

            page=start(browser)
            page.evaluate("()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(String(key).startsWith('tercis:recovery:'))throw new DOMException('Quota exceeded','QuotaExceededError');return original.call(this,key,value);};}")
            new_draft(page,'Work preserved in editor after quota error')
            page.get_by_role('button',name=re.compile('^Notificações')).click()
            expect(page.get_by_role('dialog',name='Notificações',exact=True).get_by_text(re.compile('Não foi possível guardar a cópia de recuperação'))).to_be_visible()
            page.get_by_role('dialog',name='Notificações',exact=True).get_by_role('button',name='Fechar janela',exact=True).click()
            expect(page.get_by_placeholder(NAME)).to_have_value('Work preserved in editor after quota error')
            assert backups(page)==[]
            page.close()

            page=start(browser)
            page.get_by_role('button',name=re.compile('^Notificações')).click()
            page.get_by_role('dialog',name='Notificações',exact=True).get_by_role('button',name=re.compile('^QUOTE-A')).click()
            page.get_by_placeholder(NAME).fill('Local revision before conflict')
            assert backups(page)[0]['baseVersion']==9
            page.reload();page.evaluate("window.__qa.versions['quote-a']=10")
            dialog=recover_dialog(page)
            expect(dialog.get_by_text(re.compile('A versão do servidor mudou'))).to_be_visible()
            expect(dialog.get_by_role('button',name='Recuperar no editor',exact=True)).to_have_count(0)
            dialog.get_by_role('button',name='Criar novo rascunho a partir da cópia',exact=True).click()
            expect(page.get_by_placeholder(NAME)).to_have_value('Local revision before conflict (cópia)')
            assert backups(page)[0]['budget']['id']!='quote-a'
            assert page.evaluate("window.__qa.versions['quote-a']")==10
            page.close()

            page=start(browser);new_draft(page,'Keep ambiguous save')
            page.evaluate('window.__qa.invalidReceipt=true')
            page.get_by_role('button',name='Guardar',exact=True).click()
            expect(page.get_by_text(re.compile('Gravação automática em pausa'))).to_be_visible()
            assert len(backups(page))==1
            expect(page.get_by_text('Orçamento guardado com todos os itens.',exact=True)).to_have_count(0)
            page.close()

            page=start(browser)
            page.evaluate("""window.__qa.companies=Array.from({length:1305},(_,i)=>({id:'c'+String(i).padStart(5,'0'),name:i===1304?'Hidden needle':'Client '+String(i).padStart(5,'0'),active:true,sector:'Industrial',created_at:'2026-11-20'}));window.__qa.changeProfile({full_name:'Refresh directory'});""")
            page.locator('aside.tercis-sidebar').get_by_role('button',name='Clientes',exact=True).click()
            expect(page.get_by_text(re.compile('1305 resultados'))).to_be_visible()
            search=page.get_by_role('searchbox',name='Pesquisar clientes')
            search.fill('needle')
            expect(page.get_by_role('button',name='Hidden needle',exact=True)).to_be_visible()
            search.fill('')
            expect(page.get_by_role('button',name='Clientes seguintes',exact=True)).to_be_enabled()
            page.get_by_role('button',name='Clientes seguintes',exact=True).click()
            expect(page.get_by_role('button',name='Client 00025',exact=True)).to_be_visible()
            expect(page.get_by_role('button',name='Client 00000',exact=True)).to_have_count(0)
            page.evaluate("window.__qa.companyBudgets['c00025']=Array.from({length:31},(_,i)=>({id:'history'+i,name:'History proposal '+i,ref:'H'+i,status:'rascunho',date:'2026-11-20',include_tax:false,tax_rate:0,budget_items:[]}))")
            page.get_by_role('button',name='Client 00025',exact=True).click()
            dialog=page.get_by_role('dialog',name='Client 00025',exact=True)
            dialog.get_by_role('button',name=re.compile(r'^Orçamentos \(')).click()
            expect(dialog.get_by_text('History proposal 0',exact=True)).to_be_visible()
            dialog.get_by_role('button',name='Orçamentos seguintes',exact=True).click()
            expect(dialog.get_by_text('History proposal 10',exact=True)).to_be_visible()
            expect(dialog.get_by_text('History proposal 0',exact=True)).to_have_count(0)
            page.close()

            page=start(browser)
            page.evaluate("""window.__qa.contacts=[{id:'peer',full_name:'Historic peer',organization_name:'Partner',job_title:'Contact',external:true,avatar_url:''}];window.__qa.directMessages=[...Array.from({length:60},(_,i)=>({id:'recent'+i,sender_id:'peer',recipient_id:'00000000-0000-4000-8000-000000000001',body:'Recent message '+i,created_at:'2026-11-20T12:00:00Z'})),{id:'old',sender_id:'peer',recipient_id:'00000000-0000-4000-8000-000000000001',body:'Ancient needle from history',created_at:'2020-01-01T12:00:00Z'}];""")
            page.locator('aside.tercis-sidebar').get_by_role('button',name='Mensagens',exact=True).click()
            page.locator('.chat-contact').filter(has_text='Historic peer').click()
            page.get_by_role('searchbox',name='Pesquisar todo o histórico da conversa').fill('needle')
            expect(page.get_by_role('log',name='Histórico da conversa').get_by_text('Ancient needle from history',exact=True)).to_be_visible()
            assert errors==[],errors
        finally:browser.close()
    print('PASS: durable/two-tab recovery, edits during save with quota error, conflict cloning, strict receipts, 1305-client/history pagination, old-message search')

if __name__=='__main__':main()
