"""Verify retained browser evidence and local Markdown links without a browser."""
import hashlib,json,re
from pathlib import Path

root=Path(__file__).resolve().parents[1]
folder=root/'docs/assets/tercis-ui-20261203'
manifest=json.loads((folder/'manifest.json').read_text(encoding='utf8'))
for name,expected in manifest['files'].items():
 data=(folder/name).read_bytes()
 assert len(data)==expected['bytes'] and hashlib.sha256(data).hexdigest()==expected['sha256'],name
for name in ['after','empty','stress']:
 result=json.loads((folder/(name+'.json')).read_text(encoding='utf8'))
 assert result['captures']==72 and result['violations']==0 and not result['browserErrors'],name
for name,count in [('roles',72),('auth',32),('components',8)]:
 result=json.loads((folder/(name+'.json')).read_text(encoding='utf8'))
 assert len(result['screens'])==count and not result['browserErrors'],name
 assert all(not screen['violations'] for screen in result['screens']),name
studio=json.loads((folder/'studio.json').read_text(encoding='utf8'))
assert len(studio['checks'])==12 and len(studio['audits'])==62 and not studio['pageErrors']
assert all(not screen['violations'] for screen in studio['audits'])
for name in ['tercis-ui-design-system.md','tercis-ui-validacao-20261203.md']:
 document=root/'docs'/name
 for target in re.findall(r'\]\(([^)]+)\)',document.read_text(encoding='utf8')):
  if not re.match(r'https?://',target):assert (document.parent/target.split('#')[0]).exists(),(name,target)
print(f'PASS: {len(manifest["files"])} SHA-256 artefacts, retained QA results and documentation links')
