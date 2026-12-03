"""Comparable isolated UI bundles, not a hosted Lighthouse assessment."""
import json,os,statistics,threading
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

def main():
 class Handler(SimpleHTTPRequestHandler):
  def log_message(self,*args):pass
 servers={}
 for name,directory in [('before','.tools.local/worktrees/global-ui-before-20261203/.tools.local/phase30'),('after','.tools.local/phase30')]:
  server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=directory));threading.Thread(target=server.serve_forever,daemon=True).start();servers[name]=server
 rows=[]
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  try:
   for iteration in range(5):
    for name in (['before','after'] if iteration%2==0 else ['after','before']):
     context=browser.new_context(viewport={'width':1440,'height':900},reduced_motion='reduce')
     page=context.new_page()
     page.add_init_script("""window.__perf={cls:0,lcp:null,longTasks:0};for(const type of ['layout-shift','largest-contentful-paint','longtask'])try{new PerformanceObserver(list=>{for(const entry of list.getEntries()){if(type==='layout-shift'&&!entry.hadRecentInput)__perf.cls+=entry.value;if(type==='largest-contentful-paint')__perf.lcp=entry.startTime;if(type==='longtask')__perf.longTasks+=entry.duration;}}).observe({type,buffered:true})}catch{}""")
     page.goto(f'http://127.0.0.1:{servers[name].server_port}',wait_until='load')
     page.get_by_role('heading',name='Visão geral',exact=True).wait_for()
     ready=page.evaluate('async()=>{await document.fonts.ready;return performance.now()}')
     page.wait_for_timeout(1000)
     metrics=page.evaluate("""()=>{const nav=performance.getEntriesByType('navigation')[0];const fcp=performance.getEntriesByName('first-contentful-paint')[0];return {...__perf,fcp:fcp?.startTime??null,domContentLoaded:nav.domContentLoadedEventEnd,load:nav.loadEventEnd,resources:performance.getEntriesByType('resource').reduce((n,r)=>n+r.transferSize,0)}}""")
     rows.append({'build':name,'iteration':iteration,'fontAndHeadingReadyMs':ready,**metrics});context.close()
   summary={name:{key:statistics.median([row[key] for row in rows if row['build']==name and row[key] is not None]) for key in ['fontAndHeadingReadyMs','fcp','lcp','cls','longTasks','domContentLoaded','load','resources']} for name in servers}
   out=Path('output/design-review/global-system/performance.json');out.parent.mkdir(parents=True,exist_ok=True)
   out.write_text(json.dumps({'scope':'Local real App with production CSS, isolated synthetic transport and unminified QA JavaScript. Empty dashboard, five fresh browser contexts per bundle, alternating order, same machine and 1440x900 viewport. No CPU/network throttling. LCP observed for one second after fonts/heading ready. Not production JavaScript timing, hosted performance, actual API latency or Lighthouse. Production asset sizes measured separately in bundle.json.','medians':summary,'runs':rows},ensure_ascii=False,indent=2),encoding='utf8')
   print(json.dumps(summary))
  finally:browser.close()
 for server in servers.values():server.shutdown();server.server_close()

if __name__=='__main__':main()
