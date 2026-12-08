"""Private hosted frontend only. Owner access stays in memory and on one origin."""
import json,sys,os,getpass
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

print('Ready for private staging access JSON on stdin',flush=True)
config=json.loads(getpass.getpass('Private access JSON (hidden): ') if sys.stdin.isatty() else sys.stdin.readline())
origin='https://tercis-staging-20261208.muddy-coin-0489.chatgpt.site'
if config.get('url')!=origin or config.get('project_id')!='appgprj_6b17fa1ab02881918e8f1c0b1db8141a':raise RuntimeError('Only the private TERCIS staging Site is allowed')
token=config.get('owner_access')
if not token:raise RuntimeError('Official owner access is unavailable; do not make staging public to run this test')
out=Path('output/production-readiness-20261206/hosted');out.mkdir(parents=True,exist_ok=True)
errors=[];results=[]
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
 context=browser.new_context(reduced_motion='reduce')
 def access(route):
  # Never set a global context header: requests to Supabase/CDNs must not receive it.
  request=route.request
  if urlparse(request.url).netloc!=urlparse(origin).netloc:raise RuntimeError('Owner credential origin mismatch')
  route.continue_(headers={**request.headers,'OAI-Sites-Authorization':'Bearer '+token})
 context.route(origin+'/**',access)
 page=context.new_page();page.on('pageerror',lambda error:errors.append(str(error)))
 try:
  for width,height in [(1440,1000),(390,844)]:
   page.set_viewport_size({'width':width,'height':height});response=page.goto(origin+'/',wait_until='domcontentloaded',timeout=60000)
   assert response and response.status==200,'Hosted frontend HTTP '+str(response.status if response else 'unknown')+'; access remains private'
   page.locator('h1').first.wait_for(timeout=45000);page.evaluate('async()=>await document.fonts.ready')
   meta_csp=page.locator('meta[http-equiv="Content-Security-Policy"]').get_attribute('content')
   assert meta_csp and "object-src 'none'" in meta_csp,'Staging CSP missing'
   assert 'sem configuração de servidor' not in page.locator('body').inner_text().lower()
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),'Hosted page overflow'
   page.screenshot(path=str(out/f'staging-{width}.png'),full_page=True)
   headers=response.all_headers();results.append({'width':width,'http':response.status,'heading':page.locator('h1').first.inner_text(),'metaCsp':meta_csp,'headers':{key:headers.get(key) for key in ['content-security-policy','strict-transport-security','cache-control','content-type']}})
  assert not errors,errors
  (out/'results.json').write_text(json.dumps({'scope':'Actual private hosted frontend, official owner-origin access; no Supabase user login, MFA, customer data or write workflow exercised.','url':origin,'screens':results,'pageErrors':errors},ensure_ascii=False,indent=2),encoding='utf8')
  print('PASS private hosted staging: 2 viewports, HTTPS, HTTP 200, no page overflow or JavaScript errors; real Supabase accounts still pending')
 finally:browser.close()
