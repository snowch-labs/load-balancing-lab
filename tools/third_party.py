"""Finds third-party text in files that served-files.json gives to the course by a pattern.

    python3 -B tools/third_party.py [SITE]     SITE defaults to .work/web/load-balancing-lab (build.py's output)

served-files.json names most of the course's own files by patterns, such as lessons/*/*.mjs (MIT, the course's). Shared's
licence check trusts those entries: it cannot tell that a file matched by one holds someone else's text. This check reads
every text file that a pattern of origin "course" or "generated" covers, and fails when one has
  - a licence or copyright mark of another work: the GPL or LGPL, "Licence of this text", an SPDX line that is not MIT,
    "All rights reserved", "Permission is hereby granted"; or
  - a passage of WORDS words or more, word for word, from an upstream text the course has: the unmodified sources of
    the manual set (site/manuals/source/).
Such a file needs its own exact entry in served-files.json, with its licence, origin upstream, SHA-256 and source. A file
with an exact entry is not read here, and CREDITS names the pages whose marks only credit another work. Run tests/setup.sh first: the patterns are matched as shared's check matches them."""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / '.work/shared/platform/licence-check'))
import check as shared  # noqa: E402  shared's licence check, at SHARED_REVISION

WORDS = 25
MARKS = re.compile(r'\b(?:L?GPL|GNU (?:Lesser |Library )?General Public)\b|Licen[cs]e of this text|'
                   r'SPDX-License-Identifier:\s*(?!MIT\b)\S|All rights reserved|Permission is hereby granted', re.I)
OWN = ('course', 'generated')
# Files of the course's own that name another work's licence, to credit it, and hold none of its text. The passage check
# still reads them.
CREDITS = {
    'lessons/1-4/index.html': 'credits the HAProxy manual entries that the lesson puts on lb (shared-manual.mjs)',
}


def words(text):
    return re.findall(r'[a-z0-9]+', text.lower())


def shingles(text):
    w = words(text)
    return {' '.join(w[i:i + WORDS]) for i in range(len(w) - WORDS + 1)}


def upstream_texts(root=ROOT):
    seen = set()
    for path in sorted((root / 'site/manuals/source').rglob('*')):
        if path.is_file() and shared.is_text(path):
            seen |= shingles(path.read_text(encoding='utf-8'))
    return seen


def find(site, entries, upstream):
    """[(served path, reason)] for each pattern-covered file of the course's own that holds third-party text."""
    patterns = {k: shared.pattern_regex(k) for k, v in entries.items()
                if shared.is_pattern(k) and v.get('origin') in OWN}
    problems = []
    files, _ = shared.served_files(site)
    for name, path in files.items():
        if name in entries or not any(rx.fullmatch(name) for rx in patterns.values()) or not shared.is_text(path):
            continue
        text = path.read_text(encoding='utf-8')
        mark = None if name in CREDITS else MARKS.search(text)
        if mark:
            problems.append((name, f'has "{mark[0]}", a mark of another work'))
        elif shingles(text) & upstream:
            problems.append((name, f'has {WORDS} or more words in a row from an upstream text in site/manuals/source'))
    return problems


def main(argv):
    site = Path(argv[0]) if argv else ROOT / '.work/web/load-balancing-lab'
    entries = json.loads((ROOT / 'served-files.json').read_text())['files']
    problems = find(site, entries, upstream_texts())
    for name, why in problems:
        print(f'error: {name} {why}; it is under a pattern of the course\'s own files, so it needs an exact entry in '
              'served-files.json with its licence, origin upstream, SHA-256 and source')
    if problems:
        sys.exit(1)
    print('ok: no third-party text in the files that served-files.json gives to the course by a pattern')


if __name__ == '__main__':
    main(sys.argv[1:])
