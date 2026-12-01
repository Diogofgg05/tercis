"""Fault injection for the actual release verifier; no network or database."""
import hashlib,json,runpy,tempfile,unittest,zipfile
from unittest.mock import patch
from pathlib import Path

module=runpy.run_path(str(Path(__file__).resolve().parents[1]/'scripts/package-release.py'))
verify=module['verify']
class ReleaseVerification(unittest.TestCase):
    def test_package_preserves_existing_sources_and_omits_tracked_deletions(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder)
            for name in ('dist','public','src'):(root/name).mkdir()
            release={'version':'test','sourceSha256':'checked','baseCommit':'base','branch':'test','database':{'status':'not-verified'},'uncommitted':True}
            for name in ('dist/release.json','public/release.json'):(root/name).write_text(json.dumps(release))
            (root/'dist/index.html').write_bytes(b'built app')
            (root/'src/present.ts').write_bytes(b'export const present=true;')
            with patch.dict(module['package'].__globals__,ROOT=root),patch.object(module['subprocess'],'run'),patch.object(module['subprocess'],'check_output',return_value=b'src/deleted.ts\0src/present.ts\0'):
                output=root/'candidate.zip';module['package'](output)
            inventory=verify(output)['files']
            self.assertIn('source/src/present.ts',inventory)
            self.assertIn('web/index.html',inventory)
            self.assertNotIn('source/src/deleted.ts',inventory)
    def test_reproducible_archive(self):
        with tempfile.TemporaryDirectory() as folder:
            first,second=Path(folder)/'a.zip',Path(folder)/'b.zip'
            entries={'web/index.html':b'same build'}
            manifest={'files':{name:hashlib.sha256(data).hexdigest() for name,data in entries.items()}}
            module['write_archive'](first,entries,manifest)
            module['write_archive'](second,entries,manifest)
            self.assertEqual(first.read_bytes(),second.read_bytes())
            verify(first)
    def archive(self,folder,payload=b'original',name='web/index.html',duplicate=False):
        path=Path(folder)/'candidate.zip'
        manifest={'files':{name:hashlib.sha256(b'original').hexdigest()}}
        with zipfile.ZipFile(path,'w') as archive:
            archive.writestr(name,payload)
            if duplicate:archive.writestr(name,payload)
            archive.writestr('artifact-manifest.json',json.dumps(manifest))
        return path
    def test_valid_inventory(self):
        with tempfile.TemporaryDirectory() as folder:self.assertEqual(len(verify(self.archive(folder))['files']),1)
    def test_tampered_bytes(self):
        with tempfile.TemporaryDirectory() as folder:
            with self.assertRaisesRegex(ValueError,'Checksum mismatch'):verify(self.archive(folder,b'changed'))
    def test_unsafe_paths(self):
        for name in ('../outside','C:/outside','source/.env.local','source/.git/config','source/node_modules/token'):
            with self.subTest(name=name),tempfile.TemporaryDirectory() as folder:
                with self.assertRaisesRegex(ValueError,'Unsafe archive path'):verify(self.archive(folder,name=name))
    def test_duplicate_paths(self):
        with tempfile.TemporaryDirectory() as folder:
            with self.assertWarns(UserWarning):path=self.archive(folder,duplicate=True)
            with self.assertRaisesRegex(ValueError,'Duplicate archive paths'):verify(path)
if __name__=='__main__':unittest.main()
