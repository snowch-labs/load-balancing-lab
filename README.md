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

MIT licence. The software in the machine keeps its own licences: see [`site/machine/NOTICE.txt`](site/machine/NOTICE.txt). So does each manual: see
[`site/manuals/LICENCES.md`](site/manuals/LICENCES.md).
