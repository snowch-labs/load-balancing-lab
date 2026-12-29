"""Builds and checks this course's manual set (site/manuals/) with the shared tool, platform/manuals in .work/shared, and the
two formats of formats.py. Run tests/setup.sh first.

    python3 -B tools/manuals/tool.py check            check the committed set (also run by CI; needs only Python)
    python3 -B tools/manuals/tool.py find WORD        print the pages and anchors with a word in their names
    python3 -B tools/manuals/tool.py build            build it from the pinned sources, check it, and copy it to site/manuals (Docker)
    python3 -B tools/manuals/tool.py build --verify   build it again and compare it with the committed set (Docker)

UPDATE_LOCK=1 before `build` pins the versions again. docs/manuals.md says when that is right."""
from pathlib import Path
import json, shutil, subprocess, sys, tempfile

ROOT = Path(__file__).resolve().parents[2]
SHARED, SET = ROOT/'.work/shared/platform/manuals', ROOT/'site/manuals'
HOOK = '\nif __name__ == "__main__":\n'


def assemble(folder):
    """The shared tool, unchanged but for one line in render.py that adds the course's formats."""
    shutil.copytree(SHARED, folder, dirs_exist_ok=True, ignore=shutil.ignore_patterns('tests', '__pycache__'))
    shutil.copyfile(Path(__file__).with_name('formats.py'), folder/'formats.py')
    text = (folder/'render.py').read_text()
    if text.count(HOOK) != 1:
        raise SystemExit('tool.py: the shared render.py has changed: its last part is not where tool.py adds formats.py')
    (folder/'render.py').write_text(text.replace(HOOK, '\nimport formats\nformats.install(sys.modules[__name__])\n' + HOOK))
    # The shared check converts every page again with the tools of the build. The course's formats have their own.
    text, call = (folder/'check.py').read_text(), 'errors += reconvert_text(root, pages, texts, cfg)'
    if text.count(call) != 1:
        raise SystemExit('tool.py: the shared check.py has changed: tool.py does not find where it converts the pages again')
    (folder/'check.py').write_text(text.replace(call, '''own = {p["id"] for p in cfg["pages"] if p.get("format") in ("haproxy-text", "nginx-xml")}
        errors += reconvert_text(root, [p for p in pages if p["id"] not in own], texts, cfg)
        errors += render_rules().formats.reconvert(root, cfg)'''))


def find(word):
    for page in json.loads((SET/'index.json').read_text())['pages']:
        for anchor in page['anchors']:
            if word.lower() in (anchor['id'] + ' ' + anchor['label']).lower():
                print(f"{page['id']}  {anchor['id']}  ({anchor['label']})")


def main(words):
    if words[:1] == ['find'] and len(words) == 2:
        return find(words[1])
    if words[:1] not in (['build'], ['check']) or words[1:] not in ([], ['--verify']):
        raise SystemExit(__doc__)
    with tempfile.TemporaryDirectory(prefix='manuals-tool-') as name:
        folder = Path(name)
        folder.chmod(0o755)
        assemble(folder)
        if words[0] == 'build':
            try:
                subprocess.run(['sh', folder/'build.sh', SET, *words[1:]], check=True)
            finally:
                shutil.rmtree(SET/'out', ignore_errors=True)
            return
        sys.dont_write_bytecode = True
        sys.path.insert(0, name)
        import check
        problems, count, size, _ = check.check(str(SET))
        problems += check.render_rules().formats.reconvert(str(SET), json.loads((SET/'pages.json').read_text()))
        if problems:
            raise SystemExit('\n'.join(problems) + f'\nmanual set: {len(problems)} problems')
        print(f'manual set: {count} pages are as their sources say, each with its licence and its source ({size >> 10} KB of pages)')


if __name__ == '__main__':
    main(sys.argv[1:])
