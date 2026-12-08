"""Real Vite startup without browser storage; no credentials or remote writes."""
import os,re
from playwright.sync_api import sync_playwright,expect
def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ['TERCIS_BROWSER'],headless=True)
        context=browser.new_context()
        context.add_init_script("for(const key of ['localStorage','sessionStorage'])Object.defineProperty(window,key,{get(){throw new DOMException('Storage denied','SecurityError')}})")
        page=context.new_page();errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto(os.environ.get('TERCIS_BASE_URL','http://127.0.0.1:5180'))
        expect(page.get_by_role('button',name=re.compile('Iniciar Sess.o'),exact=True)).to_be_visible()
        assert page.locator('body').inner_text().strip(),'Blank startup'
        assert not errors,errors
        browser.close()
    print('PASS application starts with both browser storage APIs blocked')
if __name__=='__main__':main()
