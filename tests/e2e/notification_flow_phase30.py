"""Real React UI with deterministic Supabase transport; no production writes.

Build: node tests/e2e/build-notification-fixture.mjs (after npm run build).
Run: python tests/e2e/notification_flow_phase30.py
Requires Playwright and Chrome/Chromium; TERCIS_BROWSER may point to Edge.
"""
import os
import re
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

FIXTURE=Path('.tools.local/phase30/index.html').resolve().as_uri()


def notifications(page):
    page.get_by_role('button',name=re.compile('^Notificações')).click()
    dialog=page.get_by_role('dialog',name='Notificações',exact=True)
    dialog.wait_for()
    return dialog


def start(browser):
    page=browser.new_page(viewport={'width':1440,'height':950})
    page.goto(FIXTURE)
    page.get_by_role('heading',name='Visão geral',exact=True).wait_for()
    return page


def main():
    executable=os.environ.get('TERCIS_BROWSER') or shutil.which('google-chrome') or shutil.which('chromium')
    assert executable,'Set TERCIS_BROWSER to a Chrome/Chromium/Edge executable'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=executable,headless=True,args=['--no-sandbox'])
        errors=[]
        browser.on('page',lambda page:page.on('pageerror',lambda error:errors.append(str(error))))
        try:
            page=start(browser)
            dialog=notifications(page)
            dialog.get_by_text('Original notification',exact=True).wait_for()
            page.evaluate("window.__qa.message='New notification';window.__qa.failContacts=true")
            dialog.get_by_role('button',name='Atualizar',exact=True).click()
            dialog.get_by_role('alert').wait_for()
            assert dialog.get_by_text('Original notification',exact=True).count()==1
            assert dialog.get_by_text('New notification',exact=True).count()==0
            page.evaluate('window.__qa.failContacts=false')
            dialog.get_by_role('button',name='Atualizar',exact=True).click()
            dialog.get_by_text('New notification',exact=True).wait_for()
            assert dialog.get_by_role('alert').count()==0

            # Deliver an old response after the new refresh has committed.
            page.evaluate("window.__qa.holdMessages=true;window.__qa.message='Stale response';window.__qa.realtime()")
            page.wait_for_function('window.__qa.messageResolvers.length===1')
            page.evaluate("window.__qa.holdMessages=false;window.__qa.message='Newest response';window.__qa.realtime()")
            dialog.get_by_text('Newest response',exact=True).wait_for()
            page.evaluate('window.__qa.messageResolvers.shift()()')
            page.wait_for_timeout(100)
            assert dialog.get_by_text('Stale response',exact=True).count()==0

            # Two real notification clicks, newest quote response arrives first.
            page.evaluate('window.__qa.holdQuote=true')
            dialog.get_by_role('button',name=re.compile('^QUOTE-A')).click()
            page.wait_for_function('window.__qa.quoteResolvers.length===1')
            dialog=notifications(page)
            dialog.get_by_role('button',name=re.compile('^QUOTE-B')).click()
            page.wait_for_function('window.__qa.quoteResolvers.length===2')
            page.evaluate('window.__qa.quoteResolvers.pop()()')
            name=page.get_by_placeholder('Ex.: Quadro geral de baixa tensão')
            name.wait_for()
            assert name.input_value()=='Current quote-b'
            page.get_by_role('button',name=re.compile('^Itens')).first.click()
            page.locator('.quote-composer-fields').get_by_text('Fresh line quote-b',exact=True).wait_for()
            assert page.locator('.quote-composer-fields').get_by_text('Fresh line quote-b',exact=True).count()==1
            page.evaluate('window.__qa.quoteResolvers.shift()()')
            page.wait_for_timeout(100)
            assert page.locator('.quote-composer-fields').get_by_text('Fresh line quote-b',exact=True).count()==1
            assert page.get_by_text('Fresh line quote-a',exact=True).count()==0
            page.get_by_role('button',name='Dados',exact=True).click()
            assert name.input_value()=='Current quote-b'
            page.close()

            page=start(browser)
            page.evaluate('window.__qa.holdQuote=true')
            notifications(page).get_by_role('button',name=re.compile('^QUOTE-A')).click()
            page.wait_for_function('window.__qa.quoteResolvers.length===1')
            page.locator('aside').get_by_role('button',name=re.compile('^Orçamentos')).click()
            page.evaluate('window.__qa.quoteResolvers.shift()()')
            page.wait_for_timeout(100)
            assert page.locator('main[data-view="budgets"]').count()==1
            assert page.get_by_placeholder('Ex.: Quadro geral de baixa tensão').count()==0
            page.close()

            page=start(browser)
            page.evaluate('window.__qa.failQuotes=true')
            notifications(page).get_by_role('button',name=re.compile('^QUOTE-A')).click()
            page.get_by_text('Quote access denied',exact=True).wait_for()
            assert page.locator('main[data-view="dashboard"]').count()==1
            assert page.get_by_text('A abrir orçamento…',exact=True).count()==0
            page.close()

            page=start(browser)
            notifications(page).get_by_text('Original notification',exact=True).wait_for()
            page.evaluate("window.__qa.calls=[];window.__qa.changeProfile({role:'client',collaborator_type:'client',organization_id:'org-b'});")
            page.get_by_role('dialog',name='Notificações',exact=True).wait_for(state='hidden')
            dialog=notifications(page)
            dialog.get_by_text('Original notification',exact=True).wait_for()
            assert dialog.get_by_role('button',name=re.compile('^QUOTE-')).count()==0
            assert not page.evaluate("window.__qa.calls.some(call=>call.rpc==='tercis_company_team')")
            page.set_viewport_size({'width':390,'height':844})
            assert dialog.evaluate('(element)=>element.getBoundingClientRect().width')<=390
            assert page.locator('.tercis-modal-overlay').evaluate('(element)=>getComputedStyle(element).backdropFilter')=='none'
            Path('.tools.local/phase30').mkdir(exist_ok=True)
            page.screenshot(path='.tools.local/phase30/notifications-mobile.png')
            assert errors==[],errors
        finally:
            browser.close()
    print('PASS: atomic refresh, error/retry, stale responses, notification to fresh quote, concurrent opening, navigation cancellation, denied access, account scope and mobile dialog')


if __name__=='__main__':
    main()
