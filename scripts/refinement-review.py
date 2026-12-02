"""Build an inspectable gallery from actual production-component browser captures."""
import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'output/design-review'
VIEWPORTS = [(1920,1080),(1728,1117),(1440,900),(1366,768),(1280,800),(1024,768),(768,1024),(430,932),(390,844),(360,800)]
AREAS = {'budgets':'Orçamentos','dashboard':'Visão geral','companies':'Clientes','catalog':'Catálogo','team':'Equipa','reports':'Relatórios','access':'Perfis e acessos','settings':'Definições','chat':'Mensagens'}
DETAILS = {'product':'Ficha do produto','editor-info':'Editor · dados','editor-items':'Editor · itens','chat-idle':'Mensagens · início','chat-active':'Mensagens · conversa'}
FOLDERS = ['refinement','refinement-empty','refinement-stress','refinement-layout','refinement-controls','refinement-zoom','refinement-interactions','refinement-states','refinement-public','automatic-notifications']
SUITES = ['tercis_ui_interactions','design_states','public_ui','automatic_workspace_notifications','quotes_workspace','recovery_pagination_phase30','commercial_experience_phase34','crm_catalog','quote_items_phase33','catalog_clients_redesign','communication_team_reports','layout_refinement','premium_controls','browser_zoom_review']
PREFIX = os.environ.get('TERCIS_REVIEW_PREFIX','refinement')
assert PREFIX in ['refinement','global-system','workspace-polish']
if PREFIX != 'refinement':
    FOLDERS = [folder.replace('refinement',PREFIX).replace('automatic-notifications',PREFIX+'-notifications') for folder in FOLDERS] + [PREFIX+'-fields']
    SUITES = SUITES + ['field_system']
if PREFIX=='workspace-polish':
    FOLDERS=FOLDERS+[PREFIX+'-components']
    SUITES=SUITES+['workspace_ui']

def read(path):
    raw = Path(path).read_bytes()
    return raw.decode('utf-16' if raw.startswith((b'\xff\xfe',b'\xfe\xff')) else 'utf-8-sig')

def load(path):
    return json.loads(read(path))

def main():
    # Refuse to turn stale screenshots into a successful verification report.
    for name in SUITES:
        log = read(ROOT / f'.tools.local/{PREFIX}-final-{name}.log')
        assert 'PASS' in log and 'Traceback' not in log, name
    for scenario in ['populated','empty','stress']:
        log = read(ROOT / f'.tools.local/{PREFIX}-final-matrix-{scenario}.log')
        assert 'Traceback' not in log and 'PASS' in log, scenario
        folder = PREFIX if scenario == 'populated' else PREFIX+'-' + scenario
        result = load(OUT / folder / 'review-result.json')
        assert result['captures'] == 90 and not result['browserErrors'] and result['violations'] == 0
    for folder in ['refinement-layout','refinement-controls','refinement-zoom','refinement-interactions']:
        folder=folder.replace('refinement',PREFIX)
        result = load(OUT / folder / 'result.json')
        assert result['status'] == 'pass' and not result['browserErrors'], folder
    frontend = read(ROOT / f'.tools.local/{PREFIX}-final-tests.log')
    tests = int(re.search(r'tests (\d+)',frontend)[1])
    assert re.search(r'pass '+str(tests)+r'\b',frontend) and re.search(r'fail 0\b',frontend)
    package = read(ROOT / f'.tools.local/{PREFIX}-final-package.log')
    assert '\nOK' in package
    audit = load(ROOT / f'.tools.local/{PREFIX}-final-audit.json')
    assert audit['metadata']['vulnerabilities']['total'] == 0
    audits = []
    for folder in FOLDERS:
        audits.extend(load(OUT / folder / 'accessibility.json'))
    assert not any(row['violations'] for row in audits)
    captures = {folder:sorted(str(path.relative_to(OUT)).replace('\\','/') for path in (OUT/folder).glob('*.png') if 'failure' not in path.name) for folder in FOLDERS+[PREFIX+'-before',PREFIX+'-targets']}
    try:
        now = datetime.now(ZoneInfo('Europe/Lisbon'))
    except ZoneInfoNotFoundError:
        now = datetime.now(timezone.utc)  # Lisbon is UTC in December.
    report = {
        'generatedAt':now.isoformat(),'frontendTests':tests,'releaseTests':int(re.search(r'Ran (\d+) tests',package)[1]),
        'browserSuites':SUITES,'viewports':VIEWPORTS,'matrixCaptures':270,
        'nativeBrowserZoom':load(OUT/(PREFIX+'-zoom')/'geometry.json'),
        'axeScans':len(audits),'axeViolations':sum(len(row['violations']) for row in audits),
        'axeIncompleteRules':sum(len(row.get('incomplete',[])) for row in audits),
        'capturesByFolder':{folder:len(paths) for folder,paths in captures.items()},
        'dependencyAlerts':0,'baseline':load(ROOT/('.tools.local/'+PREFIX+'-delivery.json'))['baseCommit'],
        'limits':['Dados sintéticos com o transporte da API isolado; o ambiente alojado não foi validado nesta revisão.','Axe tem regras que exigem revisão manual e não substitui leitor de ecrã nem testes em dispositivos físicos.','A aprovação visual pertence ao utilizador; não é atribuída uma classificação estética automática.']
    }
    (OUT/(PREFIX+'-verification.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
    (ROOT/'docs/assets/ui-refinement/verification.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
    data = {'areas':AREAS,'details':DETAILS,'viewports':VIEWPORTS,'captures':captures,'report':report}
    template = (ROOT/'scripts/refinement-review.html').read_text(encoding='utf8')
    if PREFIX!='refinement':
        template=template.replace('refinement',PREFIX).replace('automatic-notifications',PREFIX+'-notifications')
        token="cards('control-cards',data.captures['"+PREFIX+"-controls']);"
        folders=[PREFIX+'-fields',PREFIX+'-controls']+([PREFIX+'-components'] if PREFIX=='workspace-polish' else [])
        template=template.replace(token,"cards('control-cards',"+'['+','.join("...data.captures['"+folder+"']" for folder in folders)+']);')
        if PREFIX=='workspace-polish':template=template.replace("let area='budgets'","let area='dashboard'")
    (OUT/(PREFIX+'.html')).write_text(template.replace('__DATA__',json.dumps(data,ensure_ascii=False).replace('</','<\\/')),encoding='utf8')
    for previous in [OUT/'tercis-ui.html']+([OUT/'refinement.html'] if PREFIX!='refinement' else [])+([OUT/'global-system.html'] if PREFIX=='workspace-polish' else []):
      if previous.exists():
        old = previous.read_text(encoding='utf8')
        marker = '<!-- latest-refinement -->'
        if marker not in old:
            old = old.replace('<body>','<body>'+marker) if '<body>' in old else old.replace('<header>',marker+'<header>',1)
            old = old.replace(marker,marker+f'<a href="{PREFIX}.html" style="display:block;padding:14px 24px;background:#2857dc;color:white;font:600 14px system-ui">Abrir a revisão global mais recente: controlos, catálogo, editor e mensagens →</a>',1)
        elif PREFIX!='refinement':
            old=old.replace('href="refinement.html"',f'href="{PREFIX}.html"')
            if PREFIX=='workspace-polish':old=old.replace('href="global-system.html"','href="workspace-polish.html"')
        previous.write_text(old,encoding='utf8')
    print(json.dumps({'frontend':tests,'package':report['releaseTests'],'axe':len(audits),'violations':0,'gallery':'output/design-review/'+PREFIX+'.html'},ensure_ascii=False))

if __name__ == '__main__':
    main()
