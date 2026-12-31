# Load Balancing Lab

A course on load balancing with real HAProxy, nginx and Linux, in the browser, on a phone too:
<https://snowch-labs.github.io/load-balancing-lab/>. It is being written; the home page shows which chapters are online.

- [`docs/course-plan.md`](docs/course-plan.md): every chapter and lesson
- [`docs/writing-a-chapter.md`](docs/writing-a-chapter.md): how a chapter is made and tested
- [`docs/writing-a-project.md`](docs/writing-a-project.md): the optional project at the end of each part
- [`docs/manuals.md`](docs/manuals.md): the manuals that the course ships, their licences, and how they are built
- `chapters/`: one folder for each chapter. `projects/`: one for each part's project. `site/`: the parts that all lessons share. `guest/`: the Linux machine, and how it is built
- `build.py` makes the pages. Nothing generated is committed, except the manual set in `site/manuals/`
- The course works without a connection once a learner saves it in Settings. `build.py` lists every file of the site, the machine
  too, in `course-files.json`, and writes `sw.js`, which reads the saved copy. `node tests/offline.mjs` saves the course, ends every
  connection, and opens every page

It follows the rules of [course-and-lab-shared](https://github.com/snowch-labs/course-and-lab-shared), and began with the lessons and the machine of
[Network Lab](https://github.com/snowch-labs/network-lab).

```sh
tests/setup.sh && python3 -B build.py --check && node tests/lesson.mjs 6
```

## The source of the machine

The machine in `site/machine/` holds GPL and LGPL programs: the Linux kernel, BusyBox, the GNU C library, HAProxy, SeaBIOS and
others. Their complete source is on a release of this repository, and the deploy waits until it is there.

- `sources.json` pins every source file by size and SHA-256, and says, for each served binary and each of its parts, its
  licence, its source and how that source was checked. `docs/source-release-notes.md` is the text of the release.
- `python3 -B tools/source_release.py check` fails when a served binary, or a package of `guest/packages.txt`, has no source,
  or when `site/machine/SOURCE.txt` or `LICENCES-guest.txt` is stale. `tests/source_test.py` shows each way it fails.
- After the merge, the job `release` of `pages.yml` runs shared's `course-source-release.yml`. It fetches every file again
  (`tools/source_release.py fetch D KEYRING --check`), checks it against `sources.json`, publishes the release and downloads
  every file without signing in. A published release is never changed: a new guest needs a new `sources.json`, with a new
  tag, made with `fetch D KEYRING` and reviewed in its pull request, and a new `LICENCES-guest.txt` (`licences KEYRING`).
- `served-files.json` lists every file the site serves, with its licence and origin, for shared's licence check (LC-27), which
  the job `licence` of `pages.yml` runs on the built site; the deploy publishes those same bytes. Each binary's entry has the
  SHA-256, parts and sources of `sources.json` (`tests/source_test.py` checks that they agree), and the shell's
  `header-controls.mjs` is pinned by SHA-256, so a new `SHARED_REVISION` that changes it needs its new digest there.
- `tools/third_party.py` (run in CI) reads each file that `served-files.json` gives to the course by a pattern, and fails on
  another work's licence mark or on 25 words in a row from the upstream texts in `site/manuals/source/`. Such a file needs
  an exact entry, as the HAProxy manual entries of lesson 1.4 (`shared-manual.mjs`, GPL-2.0-or-later) have.
- 2026-12-30: the first release, `source-2026-12-30`, for the guest built on 2026-12-28 and committed in af77435 (#1);
  tracked in #54. Before it, the notice only pointed to Debian and v86.

MIT licence. The software in the machine keeps its own licences: see [`site/machine/NOTICE.txt`](site/machine/NOTICE.txt). So does each manual: see
[`site/manuals/LICENCES.md`](site/manuals/LICENCES.md).
