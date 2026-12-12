"""Package and verify a local release candidate. Never includes environment files or local tooling."""
import argparse,hashlib,json,subprocess,zipfile
from pathlib import Path,PurePosixPath

ROOT=Path(__file__).resolve().parent.parent
def digest(data):return hashlib.sha256(data).hexdigest()

def write_archive(output,entries,manifest):
    """Identical source/build bytes produce an identical ZIP on repeated packaging."""
    with zipfile.ZipFile(output,'w',compression=zipfile.ZIP_DEFLATED) as archive:
        payloads=dict(entries)
        payloads['artifact-manifest.json']=json.dumps(manifest,ensure_ascii=False,indent=2).encode('utf-8')
        for name,data in sorted(payloads.items()):
            info=zipfile.ZipInfo(name,date_time=(1980,1,1,0,0,0))
            info.compress_type=zipfile.ZIP_DEFLATED
            info.create_system=3
            info.external_attr=0o100644<<16
            archive.writestr(info,data)
def verify(path):
    with zipfile.ZipFile(path) as archive:
        names=archive.namelist()
        if len(names)!=len(set(names)):raise ValueError('Duplicate archive paths')
        for name in names:
            parts=PurePosixPath(name).parts
            if name.startswith('/') or parts and ':' in parts[0] or '..' in parts or '\\' in name or any(p.startswith('.env') or p in ('.git','.tools.local','node_modules','.aws','.codex','.agents') for p in parts):raise ValueError('Unsafe archive path: '+name)
        manifest=json.loads(archive.read('artifact-manifest.json'))
        expected=manifest['files']
        if set(names)!=(set(expected)|{'artifact-manifest.json'}):raise ValueError('Archive inventory mismatch')
        for name,sha in expected.items():
            if digest(archive.read(name))!=sha:raise ValueError('Checksum mismatch: '+name)
    return manifest

def package(output):
    subprocess.run(['node','scripts/release-manifest.mjs'],cwd=ROOT,check=True,capture_output=True)
    build=ROOT/'dist'
    if not (build/'release.json').is_file():raise ValueError('Run npm run build first')
    release=json.loads((build/'release.json').read_text(encoding='utf-8'))
    current=json.loads((ROOT/'public/release.json').read_text(encoding='utf-8'))
    if {k:v for k,v in release.items() if k!='generatedAt'}!={k:v for k,v in current.items() if k!='generatedAt'}:raise ValueError('Build manifest differs from current source manifest; rebuild')
    raw=subprocess.check_output(['git','ls-files','--cached','--others','--exclude-standard','-z'],cwd=ROOT).decode().split('\0')
    roots={'src','data','scripts','tests','supabase','.github','docs'}
    config={'.gitignore','package.json','package-lock.json','index.html','vite.config.ts','tailwind.config.js','postcss.config.js','eslint.config.js','README.md','THIRD_PARTY_NOTICES.md'}
    entries={}
    for name in raw:
        if not name:continue
        parts=PurePosixPath(name).parts
        if any(p.startswith('.env') or p in ('node_modules','.temp','__pycache__') or p.endswith('.local') for p in parts) or name.endswith('.pyc'):continue
        if parts[0] in roots or name.startswith(('public/catalog/','public/fonts/','public/preview/')) or name in config or name == 'public/tercis.svg' or name.startswith('tsconfig'):
            try:entries['source/'+name]=(ROOT/name).read_bytes()
            except FileNotFoundError:continue  # Tracked deletion awaiting commit.
    for path in build.rglob('*'):
        if path.is_file():entries['web/'+path.relative_to(build).as_posix()]=path.read_bytes()
    manifest={'kind':'local-release-candidate','version':release['version'],'sourceSha256':release['sourceSha256'],
              'baseCommit':release['baseCommit'],'branch':release['branch'],
              'database':release['database'],'uncommitted':release['uncommitted'],
              'files':{name:digest(data) for name,data in sorted(entries.items())}}
    output.parent.mkdir(parents=True,exist_ok=True)
    write_archive(output,entries,manifest)
    verify(output)
    sha=digest(output.read_bytes())
    output.with_suffix(output.suffix+'.sha256').write_text(sha+'  '+output.name+'\n',encoding='ascii')
    return {'artifact':str(output),'sha256':sha,'files':len(entries),'database':release['database']['status']}

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--verify',type=Path);parser.add_argument('--output',type=Path,default=ROOT/'.tools.local/release/tercis-30-candidate.zip');args=parser.parse_args()
    if args.verify:
        result=verify(args.verify);print(json.dumps({'verified':str(args.verify),'files':len(result['files']),'sourceSha256':result['sourceSha256']}))
    else:print(json.dumps(package(args.output)))
