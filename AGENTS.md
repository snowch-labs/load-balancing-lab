# Working on this course

1. Run `tests/setup.sh`. Read `.work/shared/docs/course-design-guide.md`, then `docs/writing-a-chapter.md` and your chapter in `docs/course-plan.md`.
2. Work on a branch of your own. A chapter changes only its folder in `chapters/`, and its own lines of `plan.json` when needed. If the shared parts
   (`site/`, `build.py`, `tests/`) have a fault or lack something that your chapter needs, make the smallest change that keeps every other chapter
   working, in a pull request of its own.
3. Do not rebuild the guest: `site/machine/` is large, and every lesson depends on it.
4. No personal names, email addresses, private repository names or model names in files, commits or pull requests.
5. The owner asked on 2026-12-28 for chapters to go live without waiting for a review, and gives feedback afterwards. So: open a pull request, and
   merge it (squash) yourself when every check is green. Merging publishes the site. Then look at the live page once.
