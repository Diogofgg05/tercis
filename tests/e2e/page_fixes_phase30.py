"""Real React regressions for invitations, catalog drafts, reports, chat and attachment pages.
Transport is controlled; no remote database writes or file downloads.
"""
import os,re
from playwright.sync_api import sync_playwright,expect
from module_integration_phase30 import start
from notification_flow_phase30 import notifications
from consultation_modal_phase30 import seed

def nav(page,name):page.locator('aside.tercis-sidebar').get_by_role('button',name=name,exact=True).click()
def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ['TERCIS_BROWSER'],headless=True)
        errors=[];browser.on('page',lambda page:page.on('pageerror',lambda error:errors.append(str(error))))
        try:
            page=start(browser)
            page.evaluate("window.__qa.dashboardSummary={quote_count:1,pending_count:0,approved_count:0,client_count:0,companies_count:0,quote_volume:'invalid'}")
            page.evaluate("window.dispatchEvent(new Event('focus'))")
            expect(page.get_by_text('Não foi possível carregar o painel.',exact=True)).to_be_visible()
            page.evaluate("window.__qa.accountUnavailable=true;window.__qa.invites=[{email:'ana@example.test',recipient_name:'Ana Silva',status:'pending',created_at:'2026-11-20',expires_at:'2026-12-01'},{email:'rui@example.test',recipient_name:'Rui Costa',status:'accepted',created_at:'2026-11-20',expires_at:'2026-12-01'}]")
            nav(page,'Equipa')
            assert page.evaluate("window.__qa.calls.filter(c=>c.rpc==='tercis_account_directory').length")==0
            expect(page.get_by_role('region',name=re.compile('Administra..o de contas'))).not_to_be_attached()
            page.get_by_role('button',name='Convites',exact=True).click()
            modal=page.get_by_role('dialog',name='Convites da empresa',exact=True)
            expect(modal.get_by_text('Ana Silva',exact=True)).to_be_visible()
            modal.get_by_label('Pesquisar convites').fill('ACEITE')
            expect(modal.get_by_text('Ana Silva',exact=True)).not_to_be_visible()
            expect(modal.get_by_text('Rui Costa',exact=True)).to_be_visible()
            modal.get_by_role('tab',name='Contas e acessos').click()
            expect(modal.get_by_role('alert')).to_contain_text('ainda não está disponível')
            assert 'Supabase' not in modal.inner_text() and 'migração' not in modal.inner_text()
            page.evaluate('window.__qa.accountUnavailable=false')
            modal.get_by_role('button',name='Tentar novamente').click()
            expect(modal.get_by_text('Sem contas neste filtro.')).to_be_visible()
            modal.get_by_role('button',name='Fechar',exact=True).click()
            nav(page,'Catálogo');page.get_by_role('button',name='Novo artigo').click()
            editor=page.get_by_role('dialog',name='Novo artigo',exact=True)
            editor.locator('input').first.fill('UNSAVED-ART')
            page.keyboard.press('Escape')
            discard=page.get_by_role('dialog',name='Descartar alterações do artigo?',exact=True)
            discard.get_by_role('button',name='Cancelar',exact=True).click()
            expect(editor.locator('input').first).to_have_value('UNSAVED-ART')
            editor.get_by_role('button',name='Cancelar').click()
            discard.get_by_role('button',name='Descartar alterações',exact=True).click()
            nav(page,'Relatórios')
            page.wait_for_function("window.__qa.calls.some(c=>c.rpc==='tercis_report_range')")
            previous=page.evaluate("window.__qa.calls.filter(c=>c.rpc==='tercis_report_range').length")
            page.evaluate("window.__qa.reportRows=Array.from({length:9},(_,i)=>({id:'report-'+i,date:'2026-11-19',status:'rascunho',company_id:'customer',company_name:'Customer',amount:12}));window.__qa.changeProfile({full_name:'Refresh budget data'})")
            page.wait_for_function("n=>window.__qa.calls.filter(c=>c.rpc==='tercis_report_range').length>n",arg=previous)
            page.evaluate("window.__qa.reportSummary={count:9,value:120,client_count:1,months:[{key:'invalid-month',count:1,value:20}],by_status:[],by_company:[]}")
            page.evaluate("window.dispatchEvent(new Event('focus'))")
            expect(page.get_by_role('alert').filter(has_text='O servidor não confirmou todos os valores')).to_be_visible()
            expect(page.get_by_role('button',name='Exportar documentos',exact=True)).to_be_disabled()
            assert 'NaN' not in page.locator('main').inner_text()
            page.close()

            page=start(browser)
            page.evaluate("""window.__qa.contacts=[{id:'peer',full_name:'History peer',organization_name:'Own organization',external:false}];window.__qa.directMessages=Array.from({length:51},(_,i)=>({id:'d'+String(i).padStart(3,'0'),sender_id:'peer',recipient_id:'00000000-0000-4000-8000-000000000001',body:'History message '+i,created_at:'2026-11-20T12:00:00Z',read_at:'2026-11-21T12:00:00Z'}))""")
            nav(page,'Mensagens');page.get_by_role('button').filter(has_text='History peer').click()
            older=page.get_by_role('button',name='Carregar mensagens anteriores',exact=True)
            older.click();expect(older).not_to_be_visible()
            expect(page.get_by_role('log').get_by_text('History message 0',exact=True)).to_be_visible()
            previous=page.evaluate("window.__qa.calls.filter(c=>c.table==='tercis_direct_messages').length")
            page.evaluate("window.dispatchEvent(new Event('focus'))")
            page.wait_for_function("n=>window.__qa.calls.filter(c=>c.table==='tercis_direct_messages').length>n",arg=previous)
            page.wait_for_timeout(200);expect(older).not_to_be_visible()
            page.close()

            page=start(browser);seed(page)
            page.evaluate("window.__qa.saved['quote-a'].created_at='2026-11-18T12:00:00Z'")
            page.evaluate("window.__qa.attachmentCap=23;window.__qa.attachments=Array.from({length:131},(_,i)=>({id:'f'+String(i).padStart(4,'0'),budget_id:'quote-a',file_name:'Attachment '+i,file_path:'private/'+i,mime_type:'application/pdf',size_bytes:120,scan_status:'pending',created_at:'2026-11-20T12:00:00Z'}))")
            notifications(page).get_by_role('button',name=re.compile('^QUOTE-A')).click()
            page.evaluate("window.open=()=>null")
            page.get_by_title('Exportar orçamento para o cliente (sem custos internos)').click()
            expect(page.get_by_role('alert').filter(has_text='janela para exportar')).to_be_visible()
            page.get_by_role('button',name='Ficheiros e fotos',exact=True).click()
            expect(page.get_by_text('Attachment 130',exact=True)).to_be_visible()
            more=page.get_by_role('button',name='Carregar mais anexos',exact=True)
            for _ in range(5):
                more.click();expect(more).to_be_enabled() if _<4 else expect(more).not_to_be_visible()
            expect(page.get_by_text('Attachment 0',exact=True)).to_be_visible()
            expect(page.locator('.attachment-library-summary>div').filter(has=page.get_by_text('Ficheiros',exact=True)).locator('dd')).to_have_text('131')
            expect(page.get_by_role('listitem')).to_have_count(131)
            assert not errors,errors
            page.close()
        finally:browser.close()
    print('PASS lazy invitation/access tabs, search/retry, catalog dirty guard, reports refresh/validation, exhausted chat cursor and 131 private attachments')
if __name__=='__main__':main()
