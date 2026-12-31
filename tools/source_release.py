"""The source of every program that the site serves, and the check that it is there.

    python3 -B tools/source_release.py check               # offline: sources.json covers every served binary (below)
    python3 -B tools/source_release.py check --release     # and each source file is on the release, with its size and SHA-256
    python3 -B tools/source_release.py check --release --pending-ok
                                                           # the same, but a release whose tag does not exist at all yet
                                                           # passes: a pull request's check, as the merge publishes it
    python3 -B tools/source_release.py check --download D  # and each source file downloads without signing in
    python3 -B tools/source_release.py fetch D KEYRING     # download and verify every source file into D, write sources.json
    python3 -B tools/source_release.py fetch D KEYRING --check
                                                           # the same, but compare with sources.json instead of writing it
    python3 -B tools/source_release.py notices             # write site/machine/SOURCE.txt from sources.json
    python3 -B tools/source_release.py licences KEYRING    # write site/machine/LICENCES-guest.txt from Debian's packages

Publishing is not done here. On each push to main, the job "release" of .github/workflows/pages.yml runs shared's
reusable workflow course-source-release.yml (platform/source-release/course.py in snowch-labs/course-and-lab-shared).
It runs `fetch D KEYRING --check`, requires every file's size and SHA-256 to be the ones in sources.json, publishes the
release with the notes of docs/source-release-notes.md, and downloads every file without signing in. Once the release
is published and a run has downloaded every file (a commit status records it), each run only checks it again.

A binary is a served file that is not UTF-8 text, or has the suffix of a binary or an archive, or is compiled
(COMPILED). sources.json lists each one with its SHA-256 and its parts: a part's licence, its source and how that
source was verified. A part under a copyleft licence (COPYLEFT: the GPL family, MPL, EPL, CDDL, EUPL and others that
ask for source), or whose licence the copyright file does not name, needs its source. The source files are assets of
one GitHub release of this repository, each pinned by size and SHA-256 in sources.json. The check fails on:
  - a served binary that sources.json does not list, or whose SHA-256 differs;
  - a Debian package in the guest's package list (guest/packages.txt) that has no part, or whose part does not name
    the source package and version of that list, or that has no section in LICENCES-guest.txt;
  - a copyleft part with no source, or a source with a file that sources.json does not pin;
  - a NOTICE.txt beside the binaries without the reporting routes (REPORT);
  - with --release, a pinned file that is not on the release, or has another size or SHA-256, or a release that is
    not published (with --pending-ok, only if its tag exists: no release and no tag passes, as the merge publishes it);
  - release.repository and release.target that are not this repository and course.commit;
  - release notes (NOTES) without the reporting routes;
  - a SOURCE.txt beside the binaries that is not the one that `notices` writes.

`fetch` takes Debian's files from deb.debian.org. It checks each archive's InRelease against Debian's keyring
(KEYRING, for example /usr/share/keyrings/debian-archive-keyring.gpg of the debian:bookworm image), the Sources index
against the InRelease, and each file against the Sources index and against its .dsc. When Debian's index no longer
lists a version that sources.json pins (a newer security update replaced it), `fetch --check` takes the pinned files
from where sources.json says they came from, then from snapshot.debian.org, and keeps them only with the SHA-256 that
sources.json pins (the .dsc's own, and each other file's as the .dsc lists it). SeaBIOS and v86 are taken with git at
the pinned commits, and the course's own build scripts with git archive at the commit that built the guest.
This is engineering towards shared's licensing policy. It is not a legal opinion."""
from pathlib import Path
import hashlib
import json
import lzma
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.parse

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / 'site'
INVENTORY = ROOT / 'sources.json'
NOTES = ROOT / 'docs/source-release-notes.md'
REPO = 'snowch-labs/load-balancing-lab'
GUEST = ROOT / 'guest/packages.txt'
MACHINE = 'machine'
GUEST_LICENCES = f'{MACHINE}/LICENCES-guest.txt'
IMAGE = f'{MACHINE}/lab.bin.gz'
BINARY_SUFFIXES = ('.gz', '.xz', '.bz2', '.zst', '.tar', '.zip', '.bin', '.img', '.wasm', '.o', '.ko', '.so', '.a')
COMPILED = (f'{MACHINE}/libv86.js',)
# Licences that ask for the source of the binaries they cover: the GPL family, and the file-based ones
# (MPL, EPL and its predecessor CPL, CDDL, EUPL, OSL). A licence that offers one of them as a choice counts too,
# which errs on the side of shipping source. Matched in SPDX ids, DEP-5 short names and plain names.
COPYLEFT = re.compile(r'\b(A|L)?GPL|\bGNU\b|\bMPL\b|Mozilla|\bEPL\b|Eclipse|\bCPL\b|\bCDDL\b|\bEUPL\b|\bOSL\b', re.I)
# How to report a missing source or a licence problem: written into SOURCE.txt and the release notes, and each
# NOTICE.txt beside a served binary must have it too.
REPORT = '''To report a missing source or a licence problem:
  - Report a concern or missing source, in private, by the route that shared's licence policy gives:
    https://github.com/snowch-labs/course-and-lab-shared/blob/main/docs/licence-compliance-and-remediation.md#report-a-concern
  - for a problem that is not sensitive, such as a broken link, open an issue (issues are public):
    https://github.com/snowch-labs/load-balancing-lab/issues/new
'''
NOTICE = 'NOTICE.txt'
# A copyright file that is not machine-readable: its part needs its source, as a copyleft one does.
UNREAD = 'not machine-readable: see the copyright file'
LISTING = 'SOURCE.txt'
DEBIAN = 'https://deb.debian.org'
SNAPSHOT = 'https://snapshot.debian.org'
SUITES = (('debian', 'bookworm'), ('debian', 'bookworm-updates'), ('debian-security', 'bookworm-security'))
SECTION = '==================== {} {} (source package {} {}) ===================='


def fail_list():
    errors = []
    return errors, errors.append


def sha256(path):
    with open(path, 'rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def served_files(site=SITE):
    """{name on the site: file} of every file of site/ that build.py copies (it leaves out folders named out)."""
    return {path.relative_to(site).as_posix(): path for path in sorted(site.rglob('*'))
            if path.is_file() and 'out' not in path.relative_to(site).parts}


def served_binaries(site=SITE):
    found = []
    for name, path in sorted(served_files(site).items()):
        binary = name.endswith(BINARY_SUFFIXES) or name in COMPILED
        if not binary:
            try:
                path.read_bytes().decode('utf-8')
            except UnicodeDecodeError:
                binary = True
        if binary:
            found.append(name)
    return found


def debian_rows(text):
    """The lines 'binary version source source-version' of a package list."""
    rows = []
    for line in text.splitlines():
        m = re.fullmatch(r'([a-z0-9][a-z0-9+.-]*) ([0-9]\S*) ([a-z0-9][a-z0-9+.-]*) ([0-9]\S*)', line)
        if m:
            rows.append(m.groups())
    return rows


def copyleft(licence):
    return bool(COPYLEFT.search(licence)) or licence == UNREAD


def check(inventory, site=SITE, release=None, pending_ok=False, notes=None, guest=None):
    errors, err = fail_list()
    assets, sources, served = inventory['assets'], inventory['sources'], inventory['served']
    files = served_files(site)
    for name in served_binaries(site):
        if name not in served:
            err(f'{name}: a served binary that sources.json does not list')
    for name, entry in sorted(served.items()):
        path = files.get(name)
        if path is None:
            err(f'{name}: listed in sources.json, but the site does not serve it')
            continue
        if sha256(path) != entry['sha256']:
            err(f'{name}: its SHA-256 is not the one in sources.json')
        if not entry.get('parts'):
            err(f'{name}: no parts')
        for part in entry.get('parts', []):
            label = f"{name}: {part.get('name')}"
            if not part.get('licence'):
                err(f'{label}: no licence')
            elif copyleft(part['licence']) and not part.get('source'):
                err(f'{label}: under {part["licence"]}, with no source')
            for source in part.get('source', []):
                if source not in sources:
                    err(f'{label}: its source {source} is not in sources.json')
            if part.get('source') and not part.get('verified'):
                err(f'{label}: does not say how its source was verified')
    # Every Debian package of the guest has its part, with its source package, and its copyright file is served.
    rows = debian_rows(guest if guest is not None else GUEST.read_text())
    parts = {part['name']: part for part in served.get(IMAGE, {}).get('parts', [])}
    licences = files.get(GUEST_LICENCES)
    sections = set(re.findall(r'^==================== (\S+ \S+) \(source package ', licences.read_text(), re.M)) if licences else set()
    if licences is None:
        err(f'{GUEST_LICENCES}: missing (tools/source_release.py licences writes it)')
    for package, version, source, source_version in rows:
        part = parts.get(f'{package} {version}')
        if part is None:
            err(f'{IMAGE}: {package} {version} has no part in sources.json')
        elif f'debian:{source} {source_version}' not in part.get('source', []):
            err(f'{IMAGE}: the part {package} {version} does not name its source debian:{source} {source_version}')
        if licences is not None and f'{package} {version}' not in sections:
            err(f'{GUEST_LICENCES}: no copyright file of {package} {version}')
    for key, source in sorted(sources.items()):
        if not source.get('assets'):
            err(f'source {key}: no files')
        for asset in source.get('assets', []):
            if asset not in assets:
                err(f'source {key}: its file {asset} is not pinned in sources.json')
    for asset, pin in sorted(assets.items()):
        if not re.fullmatch(r'[0-9a-f]{64}', pin.get('sha256', '')) or not isinstance(pin.get('size'), int):
            err(f'{asset}: needs its SHA-256 and size')
    tag = inventory['release'].get('tag')
    if inventory['release'].get('repository') != REPO or inventory['release'].get('target') != inventory['course']['commit']:
        err(f'release: its repository must be {REPO} and its target course.commit, the commit whose files it holds')
    if REPORT not in (notes if notes is not None else NOTES.read_text()):
        err(f'{NOTES.name} does not give the reporting routes (tools/source_release.py REPORT)')
    if release is not None and release.get('missing') is not None:
        err(f"the release {tag} cannot be read: {' '.join(release['missing'])}")
    elif release is not None and release.get('state') == 'tag':
        err(f'the tag {tag} exists, but no published release has it. Find out where it came from; do not reuse it')
    elif release is not None and release.get('state') == 'absent':
        if not pending_ok:
            err(f'the release {tag} is not published, and its tag does not exist')
    elif release is not None:
        on_release = {a['name']: a for a in release.get('assets', [])}
        for asset, pin in sorted(assets.items()):
            got = on_release.get(pin.get('name', asset))
            if got is None:
                err(f'{asset}: not on the release {tag}')
            elif got.get('size') != pin['size'] or got.get('digest') != 'sha256:' + pin['sha256']:
                err(f'{asset}: on the release with another size or SHA-256')
    for folder, text in listings(inventory).items():
        path = site / folder / LISTING
        if not path.is_file() or path.read_text() != text:
            err(f'{folder}/{LISTING} is not the one that sources.json gives: run python3 -B tools/source_release.py notices')
    for folder in sorted({name.rsplit('/', 1)[0] for name in served}):
        path = site / folder / NOTICE
        if not path.is_file() or REPORT not in path.read_text():
            err(f'{folder}/{NOTICE} does not give the reporting routes (tools/source_release.py REPORT)')
    return errors


def download_url(inventory, asset):
    pin = inventory['assets'].get(asset, {})
    return f"https://github.com/{REPO}/releases/download/{inventory['release']['tag']}/{pin.get('name', asset)}"


def listings(inventory):
    """The text of SOURCE.txt in each folder that serves a binary with a source on the release."""
    folders = {}
    for name, entry in inventory['served'].items():
        keys = sorted({s for part in entry['parts'] for s in part.get('source', [])})
        if keys:
            folders.setdefault(name.rsplit('/', 1)[0], {})[name.rsplit('/', 1)[1]] = (entry, keys)
    out = {}
    for folder, files in sorted(folders.items()):
        lines = ['The source of the programs in this folder',
                 '',
                 f'Written by tools/source_release.py from sources.json in https://github.com/{REPO}',
                 f"Every file below is on the release {inventory['release']['tag']} of that repository:",
                 f"  https://github.com/{REPO}/releases/tag/{inventory['release']['tag']}",
                 'Each line: the file\'s SHA-256, its size in bytes and its address. sources.json says, for each part of each',
                 'binary, its licence, which source is its own and how that source was verified.']
        for binary, (entry, keys) in sorted(files.items()):
            lines += ['', f'{binary} (SHA-256 {entry["sha256"]})']
            for key in keys:
                source = inventory['sources'].get(key, {'what': 'not in sources.json', 'assets': []})
                lines += ['', f'  {key}: {source["what"]}']
                for asset in source['assets']:
                    pin = inventory['assets'].get(asset, {'sha256': 'not pinned', 'size': 0})
                    lines.append(f'    {pin["sha256"]}  {pin["size"]:>10}  {download_url(inventory, asset)}')
        lines += ['', *REPORT.splitlines(), '']
        out[folder] = '\n'.join(lines)
    return out


def release_listing(inventory, run=subprocess.run):
    """The release's files, from the paginated assets endpoint (the release's own listing may be cut short).

    {'state': 'absent'} when there is no published release and no tag of that name, {'state': 'tag'} when the tag
    exists without a published release, and {'missing': [why]} when GitHub could not be read."""
    tag = inventory['release']['tag']
    gh = lambda *a: run(['gh', 'api', *a], capture_output=True, text=True)
    result = gh(f'repos/{REPO}/releases/tags/{tag}', '--jq', '.id')
    if result.returncode and 'HTTP 404' in result.stderr:
        refs = gh(f'repos/{REPO}/git/matching-refs/tags/{tag}', '--jq', '.[].ref')
        if refs.returncode:
            return {'missing': (refs.stderr or refs.stdout).strip().splitlines()[-1:], 'assets': []}
        return {'state': 'tag' if f'refs/tags/{tag}' in refs.stdout.split() else 'absent', 'assets': []}
    if result.returncode:
        return {'missing': (result.stderr or result.stdout).strip().splitlines()[-1:], 'assets': []}
    listing = gh('--paginate', f'repos/{REPO}/releases/{result.stdout.strip()}/assets?per_page=100',
                 '--jq', '.[] | {name, size, digest}')
    if listing.returncode:
        return {'missing': (listing.stderr or listing.stdout).strip().splitlines()[-1:], 'assets': []}
    return {'state': 'published', 'assets': [json.loads(row) for row in listing.stdout.splitlines() if row.strip()]}


def download_check(inventory, folder):
    """Download every pinned file without signing in, and compare its size and SHA-256."""
    errors, err = fail_list()
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    for asset, pin in sorted(inventory['assets'].items()):
        target = folder / pin.get('name', asset)
        if not target.exists() or sha256(target) != pin['sha256']:
            subprocess.run(['curl', '-fsSL', '--retry', '3', '-o', str(target), download_url(inventory, asset)], check=False,
                           env={k: v for k, v in os.environ.items() if k not in ('GH_TOKEN', 'GITHUB_TOKEN')})
        if not target.exists():
            err(f'{asset}: could not be downloaded')
        elif sha256(target) != pin['sha256'] or target.stat().st_size != pin['size']:
            err(f'{asset}: downloaded with another SHA-256 or size')
    return errors


def write_notices(inventory):
    for folder, text in listings(inventory).items():
        (SITE / folder / LISTING).write_text(text)


# ---------------------------------------------------------------- fetch


def pack(files, prefix, target):
    """A tar of these files under one folder, the same bytes on every run: sorted, owner 0, time 0."""
    import tarfile
    with tarfile.open(target, 'w', format=tarfile.PAX_FORMAT) as archive:
        for path in sorted(files, key=lambda p: Path(p).name):
            info = archive.gettarinfo(str(path), f'{prefix}/{Path(path).name}')
            info.uid = info.gid = 0
            info.uname = info.gname = ''
            info.mtime = 0
            info.mode = 0o644
            with open(path, 'rb') as stream:
                archive.addfile(info, stream)


def asset_name(text):
    """A release file's name: GitHub may rename other characters, such as + and ~."""
    return re.sub(r'[^A-Za-z0-9._-]', '_', text)


def get(url, target, check=True):
    return subprocess.run(['curl', '-fsSL', '--retry', '3', '-o', str(target), url], check=check).returncode == 0


def stanzas(path):
    text = lzma.open(path, 'rt').read() if str(path).endswith('.xz') else Path(path).read_text()
    for block in text.split('\n\n'):
        entry, key = {}, None
        for line in block.splitlines():
            if line[:1] in (' ', '\t') and key:
                entry[key] += '\n' + line.strip()
            elif ':' in line:
                key, value = line.split(':', 1)
                entry[key] = value.strip()
        if entry:
            yield entry


def signed_indexes(work, keyring):
    """Debian's InRelease of each suite, checked with gpgv, and the Sources and Packages indexes that it pins."""
    indexes = {}
    for archive, suite in SUITES:
        release = work / f'{suite}.InRelease'
        get(f'{DEBIAN}/{archive}/dists/{suite}/InRelease', release)
        result = subprocess.run(['gpgv', '--keyring', str(keyring), str(release)], capture_output=True, text=True)
        if result.returncode:
            raise SystemExit(f'{suite}: InRelease does not verify against {keyring}\n{result.stderr}')
        text = release.read_text()
        date = re.search(r'^Date: (.*)$', text, re.M)[1]
        pinned = {}
        for line in text.split('\nSHA256:\n', 1)[1].splitlines():
            if not line.startswith(' '):
                break
            sha, _size, name = line.split()
            pinned[name] = sha
        for name in ('main/source/Sources.xz', 'main/binary-i386/Packages.xz'):
            target = work / f"{suite}.{name.replace('/', '_')}"
            get(f'{DEBIAN}/{archive}/dists/{suite}/{name}', target)
            if sha256(target) != pinned[name]:
                raise SystemExit(f'{suite}: {name} is not the one that InRelease pins')
        signer = re.findall(r'Good signature from "([^"]+)"', result.stderr)
        indexes[suite] = {'archive': archive, 'date': date, 'signers': signer,
                          'sources': work / f'{suite}.main_source_Sources.xz',
                          'packages': work / f'{suite}.main_binary-i386_Packages.xz'}
    return indexes


def read_indexes(indexes):
    binaries, debsrc = {}, {}
    for suite, index in indexes.items():
        for entry in stanzas(index['packages']):
            binaries.setdefault((entry['Package'], entry['Version']), (suite, entry))
        for entry in stanzas(index['sources']):
            debsrc.setdefault((entry['Package'], entry['Version']), (suite, entry))
    return binaries, debsrc


def copyright_licences(text):
    """The licences that a copyright file names (DEP-5 'License:' lines), or UNREAD."""
    names = sorted({line.split(':', 1)[1].strip() for line in text.splitlines() if re.match(r'License:\s*\S', line)})
    return ' AND '.join(f'({n})' if ' ' in n else n for n in names) if names else UNREAD


def copyright_sections(path):
    """Each package's section of LICENCES-guest.txt, by 'package version'."""
    sections, name = {}, None
    for line in Path(path).read_text().splitlines():
        m = re.match(r'^==================== (?:The text of .*|(\S+ \S+) \(source package .*\)) ====================$', line)
        if m:
            name = m[1]
            if name:
                sections[name] = []
            continue
        if name:
            sections[name].append(line)
    return {k: '\n'.join(v) for k, v in sections.items()}


def without_dates(value):
    """The inventory with the dates of Debian's indexes left out: those change with each index, the files do not."""
    if isinstance(value, dict):
        return {k: without_dates(v) for k, v in value.items() if k != 'date'}
    if isinstance(value, list):
        return [without_dates(v) for v in value]
    if isinstance(value, str):
        return re.sub(r'whose InRelease of [^;]*? UTC is signed', 'whose InRelease of (date) is signed', value)
    return value


def compare(fetched, committed):
    """Errors where the fetched inventory differs from sources.json beyond the dates of Debian's indexes.

    The release, every file and every source must be the same. A served binary's part may differ only in how it was
    verified: a package that today's Packages index has dropped says so. That is printed, not an error."""
    errors, err = fail_list()
    old, new = without_dates(committed), without_dates(fetched)
    for section in sorted(set(old) | set(new)):
        if section in ('served', 'indexes'):
            continue
        if section == 'assets':
            for name in sorted(set(old.get('assets', {})) | set(new.get('assets', {}))):
                a, b = old.get('assets', {}).get(name), new.get('assets', {}).get(name)
                if a != b:
                    err(f'{name}: fetched as {b and {k: b[k] for k in ("size", "sha256")}}, '
                        f'sources.json has {a and {k: a[k] for k in ("size", "sha256")}}'
                        + ('' if not a or not b or (a['size'], a['sha256']) != (b['size'], b['sha256'])
                           else ' (the same bytes; its "from" or "verified" differs)'))
        elif old.get(section) != new.get(section):
            keys = old.get(section, {}), new.get(section, {})
            changed = sorted(k for k in set(keys[0]) | set(keys[1]) if keys[0].get(k) != keys[1].get(k)) \
                if all(isinstance(x, dict) for x in keys) else ['(whole)']
            err(f'{section}: fetched differently from sources.json: {", ".join(changed[:10])}')
    if old.get('served') != new.get('served'):
        print('Note: the parts of served binaries differ beyond the dates (for example a package that today\'s '
              'Packages index no longer has). The source files are what counts here; sources.json is unchanged.')
    return errors


def from_snapshot(package, version, name, want, target):
    """name of Debian's source package version from snapshot.debian.org, if it has the SHA-256 want."""
    listing = target.with_name(target.name + '.snapshot.json')
    url = f'{SNAPSHOT}/mr/package/{urllib.parse.quote(package)}/{urllib.parse.quote(version)}/srcfiles?fileinfo=1'
    if not get(url, listing, check=False):
        return False
    try:
        data = json.loads(listing.read_text())
    finally:
        listing.unlink(missing_ok=True)
    for row in data.get('result', []):
        h = row.get('hash', '') if isinstance(row, dict) else ''
        names = [i.get('name') for i in data.get('fileinfo', {}).get(h, []) if isinstance(i, dict)]
        if re.fullmatch(r'[0-9a-f]{40}', h) and name in names:
            if get(f'{SNAPSHOT}/file/{h}', target, check=False) and sha256(target) == want:
                return True
    return False


def fetch(out, keyring, check_only=False):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    scratch = Path(tempfile.mkdtemp(prefix='source-release-'))
    indexes = signed_indexes(scratch, Path(keyring))
    binaries, debsrc = read_indexes(indexes)
    plan = json.loads(INVENTORY.read_text()) if INVENTORY.exists() else {}
    old_parts = {p['name']: p for p in plan.get('served', {}).get(IMAGE, {}).get('parts', [])}
    inventory = {'schema': 1, 'release': plan.get('release', {}), 'assets': {}, 'sources': {}, 'served': {},
                 'course': plan.get('course', {})}
    assets, sources = inventory['assets'], inventory['sources']

    def pin_file(path, origin, verified, name=None):
        name = name or path.name
        entry = {'sha256': sha256(path), 'size': path.stat().st_size, 'from': origin, 'verified': verified}
        if name in assets and assets[name]['sha256'] != entry['sha256']:
            raise SystemExit(f'{name}: two files of one name')
        assets[name] = entry
        return name

    def dsc_files(dsc):
        listed = {}
        for row in stanzas(dsc):
            for line in row.get('Checksums-Sha256', '').splitlines():
                if line.strip():
                    sha, _size, name = line.split()
                    listed[name] = sha
        return listed

    def debian_source(package, version):
        """The tar of Debian's source package, made from its files, which are then deleted (only the tar is kept)."""
        key = f'debian:{package} {version}'
        if key in sources:
            return key
        folder = asset_name(f'{package}_{version}')
        raw = scratch / folder
        raw.mkdir()
        tar = out / f'debian-source_{folder}.tar'
        if (package, version) in debsrc:
            suite, entry = debsrc[(package, version)]
            index = indexes[suite]
            files = {}
            for line in entry['Checksums-Sha256'].splitlines():
                if line.strip():
                    sha, size, name = line.split()
                    files[name] = (sha, int(size))
            for name, (sha, size) in sorted(files.items()):
                get(f"{DEBIAN}/{index['archive']}/{entry['Directory']}/{name}", raw / name)
                if sha256(raw / name) != sha or (raw / name).stat().st_size != size:
                    raise SystemExit(f'{name}: not the file that the Sources index pins')
            names = sorted(files)
            origin = f"{DEBIAN}/{index['archive']}/{entry['Directory']}/: " + ', '.join(names)
            how = (f"Sources of Debian {suite} ({index['archive']}), whose InRelease of {index['date']} is signed by "
                   f"{'; '.join(index['signers'])}; each file's SHA-256 matches the Sources index and the .dsc")
            old = None
        else:
            # Debian's index has dropped this version. Only a check of what sources.json already pins can go on:
            # each file must have the SHA-256 that sources.json gives it.
            old = plan.get('sources', {}).get(key)
            if not check_only or not old:
                raise SystemExit(f'{package} {version}: not in the Sources of {", ".join(indexes)} today, and sources.json '
                                 'does not pin it. Pin a version that Debian has, and rebuild what uses it.')
            where = plan['assets'][old['assets'][0]]['from'].split(': ', 1)[0]
            for name, sha in sorted(old['files'].items()):
                if not (get(where + name, raw / name, check=False) and sha256(raw / name) == sha) \
                        and not from_snapshot(package, version, name, sha, raw / name):
                    raise SystemExit(f'{package} {version}: {name} with the SHA-256 that sources.json pins is not at '
                                     f'{where} or on snapshot.debian.org. Nothing is published.')
            names = sorted(old['files'])
            print(f'Note: {package} {version} is no longer in Debian\'s index; its files were found with the SHA-256 '
                  'that sources.json pins.')
        dsc = next(n for n in names if n.endswith('.dsc'))
        if dsc_files(raw / dsc) != {n: sha256(raw / n) for n in names if n != dsc}:
            raise SystemExit(f'{dsc}: its checksums do not match its files')
        pack([raw / n for n in names], folder, tar)
        digests = {n: sha256(raw / n) for n in names}
        shutil.rmtree(raw)
        if old:
            assets[tar.name] = dict(plan['assets'][tar.name], sha256=sha256(tar), size=tar.stat().st_size)
            sources[key] = dict(old, files=digests)
            return key
        pin_file(tar, origin, how)
        sources[key] = {'what': f"Debian's source package {package} {version}, unchanged: its files in the folder {folder}/ of the tar",
                        'assets': [tar.name], 'verified': how, 'files': digests}
        return key

    def part(package, version, source, source_version, licence, extra=()):
        found = binaries.get((package, version))
        keys = [debian_source(source, source_version)]
        built = []
        if found and found[1].get('Built-Using'):
            for item in found[1]['Built-Using'].split(','):
                m = re.match(r'\s*(\S+) \(= (\S+)\)', item)
                built.append(f'{m[1]} {m[2]}')
        elif not found:
            built = old_parts.get(f'{package} {version}', {}).get('built_using', [])
        keys += [debian_source(*b.split(' ')) for b in built]
        keys += [debian_source(*x) for x in extra]
        how = (f"the binary package and its version are in Debian's signed Packages index ({found[0]})" if found else
               "not in the Packages index of today: version from guest/packages.txt, Built-Using as sources.json had it")
        record = {'name': f'{package} {version}', 'licence': licence, 'source': list(dict.fromkeys(keys)), 'verified': how}
        if built:
            record['built_using'] = built
        return record

    licences = copyright_sections(SITE / GUEST_LICENCES)
    parts = []
    for package, version, source, source_version in debian_rows(GUEST.read_text()):
        # The image's own package is from linux-signed-i386: its signatures and packaging. It names linux in Built-Using.
        extra = [('linux-signed-i386', version.replace('-', '+', 1))] if package.startswith('linux-image-') else ()
        parts.append(part(package, version, source, source_version, copyright_licences(licences.get(f'{package} {version}', '')), extra))
    course = plan['course']
    for item in course['parts']:
        parts.append(item)
    inventory['served'][IMAGE] = {'parts': parts}
    for key, spec in course['sources'].items():
        names = []
        for item in spec.get('files', []):
            path = out / item['name']
            subprocess.run(['bash', '-c', item['make'], 'make', str(path)], check=True, cwd=ROOT)
            names.append(pin_file(path, item['make'], spec['verified']))
        sources[key] = {'what': spec['what'], 'assets': names, 'verified': spec['verified']}
    for name, entry in course['served'].items():
        inventory['served'][name] = json.loads(json.dumps(entry))
    for name in list(inventory['served']):
        inventory['served'][name] = {'sha256': sha256(SITE / name), **inventory['served'][name]}
    inventory['indexes'] = {suite: {'archive': i['archive'], 'date': i['date'], 'signed_by': i['signers']}
                            for suite, i in indexes.items()}
    shutil.rmtree(scratch)
    if check_only:
        errors = compare(inventory, plan)
        print('\n'.join(errors) or f'ok: the fetched files and sources are those of sources.json '
              f'({len(assets)} files, {sum(a["size"] for a in assets.values())} bytes); only the index dates may differ')
        return 1 if errors else 0
    INVENTORY.write_text(json.dumps(inventory, indent=1, ensure_ascii=False) + '\n')
    print(f"{len(assets)} files, {sum(a['size'] for a in assets.values())} bytes, {len(sources)} sources, "
          f"{len(inventory['served'])} binaries")
    return 0


# ---------------------------------------------------------------- licences


def write_licences(keyring):
    """LICENCES-guest.txt: the copyright file of each Debian package of guest/packages.txt, as its .deb ships it,
    and the licence texts of /usr/share/common-licenses that they point to (from base-files). Each .deb is checked
    against Debian's signed Packages index. Run it after each build of the guest: check fails while a package of
    guest/packages.txt has no section."""
    scratch = Path(tempfile.mkdtemp(prefix='guest-licences-'))
    indexes = signed_indexes(scratch, Path(keyring))
    binaries, _ = read_indexes(indexes)

    def unpack(package, version):
        if (package, version) not in binaries:
            raise SystemExit(f'{package} {version}: not in the Packages index of today, so its .deb cannot be checked')
        suite, entry = binaries[(package, version)]
        deb = scratch / 'package.deb'
        get(f"{DEBIAN}/{indexes[suite]['archive']}/{entry['Filename']}", deb)
        if sha256(deb) != entry['SHA256']:
            raise SystemExit(f'{package} {version}: the .deb is not the one that the Packages index pins')
        root = scratch / 'root'
        shutil.rmtree(root, ignore_errors=True)
        root.mkdir()
        tar = subprocess.run(['dpkg-deb', '--fsys-tarfile', str(deb)], check=True, capture_output=True).stdout
        subprocess.run(['tar', '-x', '-C', str(root), '--wildcards', './usr/share/doc/*', './usr/share/common-licenses/*'],
                       input=tar, check=False, capture_output=True)
        deb.unlink()
        return root

    rows = debian_rows(GUEST.read_text())
    texts = {}
    for package, version, source, source_version in rows:
        root = unpack(package, version)
        doc = root / 'usr/share/doc' / package
        if doc.is_symlink():
            # The package's doc folder is a link to the folder of another binary of the same source (dh_installdocs
            # --link-doc): that package's copyright file is the one that the guest's system has.
            other = os.readlink(doc).strip('/').rsplit('/', 1)[-1]
            other_version = next((v for p, v, s, _ in rows if p == other), None) or \
                next(v for (p, v) in binaries if p == other and binaries[(p, v)][1].get('Source', p).split(' ')[0] == source)
            doc = unpack(other, other_version) / 'usr/share/doc' / other
        texts[(package, version, source, source_version)] = (doc / 'copyright').read_text()
    base = next(v for (p, v) in binaries if p == 'base-files' and binaries[(p, v)][0] == 'bookworm')
    common = unpack('base-files', base) / 'usr/share/common-licenses'
    lines = ['The copyright files of the Debian packages in the emulated machine (lab.bin.gz), and the licence texts that they',
             'name. Written by tools/source_release.py licences from each package\'s .deb, checked against Debian\'s signed',
             'Packages index; the licence texts are those of /usr/share/common-licenses in base-files ' + base + '.',
             'guest/packages.txt has the version and the source of each package.']
    out = '\n'.join(lines) + '\n'
    for (package, version, source, source_version), text in sorted(texts.items()):
        out += '\n\n' + SECTION.format(package, version, source, source_version) + '\n\n' + text
    for path in sorted(common.iterdir()):
        if not path.is_symlink():
            out += f'\n\n==================== The text of /usr/share/common-licenses/{path.name} ====================\n\n'
            out += path.read_text()
    (SITE / GUEST_LICENCES).write_text(out)
    shutil.rmtree(scratch)
    print(f'{GUEST_LICENCES}: {len(texts)} packages, {len(out)} bytes')
    return 0


def main(argv):
    if argv[:1] == ['fetch'] and len(argv) in (3, 4) and argv[3:] in ([], ['--check']):
        return fetch(argv[1], argv[2], check_only='--check' in argv)
    if argv[:1] == ['licences'] and len(argv) == 2:
        return write_licences(argv[1])
    inventory = json.loads(INVENTORY.read_text())
    if argv == ['notices']:
        return write_notices(inventory)
    if argv[:1] == ['check']:
        release = release_listing(inventory) if '--release' in argv else None
        pending_ok = '--pending-ok' in argv
        errors = check(inventory, release=release, pending_ok=pending_ok)
        if release is not None and release.get('state') == 'absent' and pending_ok and not errors:
            print(f"::notice::The release {inventory['release']['tag']} has no release and no tag yet. It will be "
                  f"published when this merges (pages.yml, job release). Every other check ran.")
        if '--download' in argv:
            errors += download_check(inventory, argv[argv.index('--download') + 1])
        print('\n'.join(errors) or f"ok: {len(inventory['served'])} binaries, {len(inventory['assets'])} source files"
              f"{' on the release' if release is not None and release.get('state') == 'published' else ''}")
        return 1 if errors else 0
    raise SystemExit(__doc__)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
