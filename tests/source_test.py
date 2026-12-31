"""tools/source_release.py check fails when a served binary has no source: each case below breaks one thing and must
give an error. So do the agreement of served-files.json with sources.json, and tools/third_party.py. The release is the listing that GitHub's API gives, made here from sources.json, so this runs offline.

    python3 -B tests/source_test.py
"""
from pathlib import Path
import copy
import json
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
import source_release as sr  # noqa: E402
import third_party as tp  # noqa: E402  (needs tests/setup.sh: it uses shared's licence check)

inventory = json.loads((ROOT / 'sources.json').read_text())
release = {'state': 'published', 'assets': [{'name': pin.get('name', name), 'size': pin['size'], 'digest': 'sha256:' + pin['sha256']}
                                            for name, pin in inventory['assets'].items()]}
guest = sr.GUEST.read_text()
notes = sr.NOTES.read_text()
fail = []


def expect(label, errors, words):
    if not any(words in e for e in errors):
        fail.append(f'{label}: expected an error with "{words}", got {errors[:3]}')


if sr.check(inventory, release=release):
    fail.append(f'the inventory as committed fails: {sr.check(inventory, release=release)[:3]}')

image = sr.IMAGE
linux = next(k for k in inventory['sources'] if k.startswith('debian:linux '))
asset = inventory['sources'][linux]['assets'][0]
cases = []
broken = copy.deepcopy(inventory); del broken['served']['machine/v86.wasm']
cases.append(('missing entry', broken, {}, 'a served binary that sources.json does not list'))
broken = copy.deepcopy(inventory); broken['served']['machine/seabios.bin']['sha256'] = '0' * 64
cases.append(('changed binary', broken, {}, 'its SHA-256 is not the one in sources.json'))
broken = copy.deepcopy(inventory); broken['served']['machine/vgabios.bin']['parts'][0]['source'] = []
cases.append(('LGPL part without source', broken, {}, 'with no source'))
for licence in ('GPL-2', 'LGPL-2.1+', 'MPL-2.0', 'EPL-2.0', 'CDDL-1.0', 'Mozilla Public License 2.0', sr.UNREAD):
    broken = copy.deepcopy(inventory)
    broken['served'][image]['parts'].append({'name': 'a library', 'licence': licence, 'source': [], 'verified': 'test'})
    cases.append((f'{licence} part without source', broken, {}, 'with no source'))
broken = copy.deepcopy(inventory); broken['served'][image]['parts'][0]['licence'] = ''
cases.append(('part without licence', broken, {}, 'no licence'))
broken = copy.deepcopy(inventory); broken['served'][image]['parts'][0]['verified'] = ''
cases.append(('source not verified', broken, {}, 'does not say how its source was verified'))
broken = copy.deepcopy(inventory); broken['served'][image]['parts'][0]['source'].append('debian:nothing 1')
cases.append(('unknown source', broken, {}, 'is not in sources.json'))
broken = copy.deepcopy(inventory); del broken['assets'][asset]
cases.append(('unpinned file', broken, {}, 'is not pinned in sources.json'))
broken = copy.deepcopy(inventory); broken['assets'][asset]['sha256'] = 'x'
cases.append(('pin without SHA-256', broken, {}, 'needs its SHA-256 and size'))
broken = copy.deepcopy(inventory)
broken['served'][image]['parts'] = [p for p in broken['served'][image]['parts'] if not p['name'].startswith('busybox-static ')]
cases.append(('guest package without part', broken, {}, 'busybox-static 1:1.35.0-4+deb12u1+b1 has no part'))
broken = copy.deepcopy(inventory)
for part in broken['served'][image]['parts']:
    if part['name'].startswith('linux-image-'):
        part['source'] = [s for s in part['source'] if s != linux]
cases.append(('kernel without linux', broken, {}, 'does not name its source debian:linux 6.1.195-1'))
cases.append(('a new package in the guest', inventory, {'guest': guest + 'gawk 1:5.2.1-2 gawk 1:5.2.1-2\n'}, 'gawk 1:5.2.1-2 has no part'))
cases.append(('another source version', inventory, {'guest': guest.replace('6.1.195-1 linux 6.1.195-1', '6.1.195-1 linux 6.1.196-1')},
              'does not name its source debian:linux 6.1.196-1'))
broken = copy.deepcopy(inventory); broken['release']['target'] = '0' * 40
cases.append(('release target', broken, {}, 'its target course.commit'))
broken = copy.deepcopy(inventory); broken['release']['repository'] = 'snowch-labs/network-lab'
cases.append(('release repository', broken, {}, 'its repository must be'))
cases.append(('notes without the routes', inventory, {'notes': notes.replace('#report-a-concern', '')}, 'does not give the reporting routes'))
# The release: a file missing, another digest, no release and no tag, a tag without a release, an unreadable listing.
cases.append(('file not on the release', inventory, {'release': dict(release, assets=[a for a in release['assets'] if a['name'] != asset])},
              'not on the release'))
cases.append(('file with another digest', inventory, {'release': dict(release, assets=[dict(a, digest='sha256:' + '0' * 64) for a in release['assets']])},
              'another size or SHA-256'))
cases.append(('no release on main', inventory, {'release': {'state': 'absent', 'assets': []}}, 'is not published, and its tag does not exist'))
cases.append(('a tag without a release', inventory, {'release': {'state': 'tag', 'assets': []}, 'pending_ok': True}, 'no published release has it'))
cases.append(('unreadable release', inventory, {'release': {'missing': ['HTTP 502'], 'assets': []}}, 'cannot be read'))
for label, broken, extra, words in cases:
    expect(label, sr.check(broken, **{'release': release, **extra}), words)
if sr.check(inventory, release={'state': 'absent', 'assets': []}, pending_ok=True):
    fail.append('no release and no tag on a pull request should pass with --pending-ok')

# Files on the site: a new binary, a stale SOURCE.txt, a notice without the routes, a missing copyright file.
site = Path(tempfile.mkdtemp())
try:
    shutil.copytree(sr.SITE / sr.MACHINE, site / sr.MACHINE)
    if sr.check(inventory, site=site, release=release):
        fail.append(f'the copy of machine/ fails: {sr.check(inventory, site=site, release=release)[:3]}')
    (site / 'machine/extra.wasm').write_bytes(b'\0asm')
    expect('unlisted binary', sr.check(inventory, site=site, release=release), 'machine/extra.wasm: a served binary')
    (site / 'machine/extra.wasm').unlink()
    (site / 'machine/out').mkdir()
    (site / 'machine/out/left.bin').write_bytes(b'\0')
    if sr.check(inventory, site=site, release=release):
        fail.append('a folder named out is not served (build.py leaves it out), so its files must not count')
    shutil.rmtree(site / 'machine/out')
    listing = site / 'machine/SOURCE.txt'
    listing.write_text(listing.read_text().replace('debian-source_', 'debian_', 1))
    expect('stale SOURCE.txt', sr.check(inventory, site=site, release=release), 'SOURCE.txt is not the one')
    shutil.copy(sr.SITE / 'machine/SOURCE.txt', listing)
    notice = site / 'machine/NOTICE.txt'
    notice.write_text(notice.read_text().replace('issues/new', 'issues'))
    expect('notice without the routes', sr.check(inventory, site=site, release=release), 'NOTICE.txt does not give the reporting routes')
    shutil.copy(sr.SITE / 'machine/NOTICE.txt', notice)
    licences = site / sr.GUEST_LICENCES
    licences.write_text(licences.read_text().replace('==================== netbase 6.4 ', '==================== netbase 6.3 '))
    expect('copyright file missing', sr.check(inventory, site=site, release=release), 'no copyright file of netbase 6.4')
    licences.unlink()
    expect('LICENCES-guest.txt missing', sr.check(inventory, site=site, release=release), 'LICENCES-guest.txt: missing')
finally:
    shutil.rmtree(site)

# The release listing, from GitHub's answers.
def fake(answers):
    def run(args, **_):
        for key, (code, out, err) in answers.items():
            if key in ' '.join(args):
                return subprocess.CompletedProcess(args, code, out, err)
        raise AssertionError(args)
    return run


tag = inventory['release']['tag']
got = sr.release_listing(inventory, fake({'releases/tags/': (1, '', 'HTTP 404'), 'matching-refs': (0, '', '')}))
if got.get('state') != 'absent':
    fail.append(f'no release and no tag: {got}')
got = sr.release_listing(inventory, fake({'releases/tags/': (1, '', 'HTTP 404'), 'matching-refs': (0, f'refs/tags/{tag}-2\n', '')}))
if got.get('state') != 'absent':
    fail.append(f'only a longer tag: {got}')
got = sr.release_listing(inventory, fake({'releases/tags/': (1, '', 'HTTP 404'), 'matching-refs': (0, f'refs/tags/{tag}\n', '')}))
if got.get('state') != 'tag':
    fail.append(f'a tag only: {got}')
got = sr.release_listing(inventory, fake({'releases/tags/': (0, '7\n', ''), 'assets?per_page': (0, '{"name": "a", "size": 1, "digest": "sha256:00"}\n', '')}))
if got != {'state': 'published', 'assets': [{'name': 'a', 'size': 1, 'digest': 'sha256:00'}]}:
    fail.append(f'published: {got}')
got = sr.release_listing(inventory, fake({'releases/tags/': (1, '', 'HTTP 502')}))
if 'missing' not in got:
    fail.append(f'read error: {got}')

# fetch --check: a later index date passes; another file, or another source, fails.
fetched = copy.deepcopy(inventory)
fetched['indexes']['bookworm-security']['date'] = 'Thu, 31 Dec 2026 00:00:00 UTC'
for source in fetched['sources'].values():
    source['verified'] = re.sub(r'whose InRelease of [^;]*? UTC is signed', 'whose InRelease of Thu, 31 Dec 2026 00:00:00 UTC is signed',
                                source['verified'])
if sr.compare(fetched, inventory):
    fail.append(f'a later index date: {sr.compare(fetched, inventory)}')
fetched = copy.deepcopy(inventory); fetched['assets'][asset]['sha256'] = '1' * 64
expect('fetched file differs', sr.compare(fetched, inventory), asset)
fetched = copy.deepcopy(inventory); fetched['sources'][linux]['files'] = {}
expect('fetched source differs', sr.compare(fetched, inventory), 'sources: fetched differently')

# served-files.json (shared's licence check) gives each binary the SHA-256, parts and sources of sources.json.
def served_problems(inventory, served_files):
    problems = []
    for name, entry in inventory['served'].items():
        listed = served_files.get(name, {})
        if listed.get('sha256') != entry['sha256']:
            problems.append(f'served-files.json: {name} has another SHA-256 than sources.json')
        want = [(p['name'], p['licence'], ['release:' + s for s in p['source']]) for p in entry['parts']]
        if [(p.get('name'), p.get('licence'), p.get('source')) for p in listed.get('parts', [])] != want:
            problems.append(f'served-files.json: the parts of {name} are not those of sources.json')
    return problems


served_files = json.loads((ROOT / 'served-files.json').read_text())['files']
fail += served_problems(inventory, served_files)
broken = copy.deepcopy(served_files); broken[image]['sha256'] = '0' * 64
expect('served-files.json SHA-256', served_problems(inventory, broken), f'{image} has another SHA-256')
broken = copy.deepcopy(served_files); broken[image]['parts'][0]['licence'] = 'MIT'
expect('served-files.json licence of a part', served_problems(inventory, broken), f'the parts of {image}')
broken = copy.deepcopy(served_files); broken[image]['parts'][0]['source'] = []
expect('served-files.json source of a part', served_problems(inventory, broken), f'the parts of {image}')
broken = copy.deepcopy(served_files); del broken['machine/v86.wasm']
expect('served-files.json missing binary', served_problems(inventory, broken), 'machine/v86.wasm has another SHA-256')

# tools/third_party.py: a file of the course's own, under a pattern, with another work's text in it.
with tempfile.TemporaryDirectory() as name:
    site = Path(name)
    (site / 'lessons/1-1').mkdir(parents=True)
    passage = ' '.join(f'word{i}' for i in range(40))
    entries = {'lessons/*/*.mjs': {'licence': 'MIT', 'origin': 'generated'}}
    (site / 'lessons/1-1/own.mjs').write_text('export const A = 1; // MIT, the course\'s\n')
    if tp.find(site, entries, tp.shingles(passage)):
        fail.append('third_party.py: a file of the course\'s own is reported')
    (site / 'lessons/1-1/quoted.mjs').write_text(f'export const T = `{passage}`;\n')
    expect('third-party passage', [' '.join(p) for p in tp.find(site, entries, tp.shingles(passage))], 'quoted.mjs has 25')
    (site / 'lessons/1-1/quoted.mjs').write_text('// Licence of this text: GNU GPL version 2 or later\n')
    expect('third-party licence mark', [' '.join(p) for p in tp.find(site, entries, set())], 'quoted.mjs has')
    entries['lessons/1-1/quoted.mjs'] = {'licence': 'GPL-2.0-or-later', 'origin': 'upstream'}
    if tp.find(site, entries, set()):
        fail.append('third_party.py: a file with its own exact entry is reported')
print('\n'.join(fail) or f'ok: {len(cases)} cases of the inventory, 6 of the site, 5 release listings, 3 fetch comparisons, 4 of served-files.json and 4 of third_party.py')
sys.exit(1 if fail else 0)
