"""Actual AuthProvider with controlled session events and delayed profile reads."""
import os
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

def main():
    executable=os.environ.get('TERCIS_BROWSER') or shutil.which('google-chrome') or shutil.which('chromium')
    assert executable,'Set TERCIS_BROWSER'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=executable,headless=True,args=['--no-sandbox'])
        try:
            page=browser.new_page();errors=[]
            page.on('pageerror',lambda error:errors.append(str(error)))
            page.goto(Path('.tools.local/phase30-session/index.html').resolve().as_uri())
            expect(page.get_by_test_id('loading')).to_have_text('ready')
            page.evaluate("window.__authQA.emit('a');window.__authQA.emit('b')")
            page.wait_for_function('window.__authQA.reads.length===2')
            page.evaluate('window.__authQA.reads.shift().finish()')
            expect(page.get_by_test_id('loading')).to_have_text('loading')
            expect(page.get_by_test_id('identity')).to_have_text('none')
            page.evaluate('window.__authQA.reads.shift().finish()')
            expect(page.get_by_test_id('identity')).to_have_text('b')
            expect(page.get_by_test_id('loading')).to_have_text('ready')
            page.evaluate("window.__authQA.emit('c')")
            expect(page.get_by_test_id('identity')).to_have_text('none')
            expect(page.get_by_test_id('loading')).to_have_text('loading')
            page.wait_for_function('window.__authQA.reads.length===1')
            page.evaluate('window.__authQA.emit(null);window.__authQA.reads.shift().finish()')
            expect(page.get_by_test_id('identity')).to_have_text('none')
            expect(page.get_by_test_id('session')).to_have_text('none')
            page.evaluate("window.__authQA.emit('d')")
            page.wait_for_function('window.__authQA.reads.length===1')
            page.evaluate('window.__authQA.reads.shift().finish();window.__authQA.logoutFails=true')
            expect(page.get_by_test_id('identity')).to_have_text('d')
            page.get_by_role('button',name='Sair',exact=True).click()
            expect(page.get_by_role('alert')).to_contain_text('Não foi possível terminar a sessão')
            expect(page.get_by_test_id('session')).to_have_text('d')
            page.evaluate("window.__authQA.logoutFails=false;window.dispatchEvent(new Event('focus'))")
            page.wait_for_function('window.__authQA.reads.length===1')
            page.evaluate('window.__authQA.reads.shift().finish()')
            expect(page.get_by_role('alert')).to_have_count(0)
            page.get_by_role('button',name='Sair',exact=True).click()
            expect(page.get_by_test_id('session')).to_have_text('none')
            assert errors==[],errors
        finally:browser.close()
    print('PASS: real AuthProvider rejects stale profiles, preserves pending loading, clears account data and reports failed logout')

if __name__=='__main__':main()
