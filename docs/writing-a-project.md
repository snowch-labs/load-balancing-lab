# Write a part's project

Each part ends with an optional project: one shop that the learner sets up and mends in four or five steps (the shared guide,
"Practice after the lessons"). It follows the projects of Network Lab. A project is one folder, `projects/FOLDER/`, named in
`plan.json` with its part (`project`: `folder`, `id`, `title`). It is online as soon as its `project.json` is on `main`, and its
row stands at the end of its part on the contents page.

| File | What |
|---|---|
| `project.json` | `objective` (one sentence) and `steps` (the title of each step, four or five) |
| `project.html` | The words of the page, in parts |
| `project.mjs` | What each step does: its shop, what changes when it begins, and its check |
| `project.test.mjs` | How the test goes through it |
| `notes.md` | The design: each step, what it needs from which lessons, and what was tried in the guest |

## How a project differs from a chapter task

- **One shop, in steps that build on each other.** When the learner goes on, the shop stays as they left it, and only the
  step's `begin` changes it: a new fault, a new server, more visitors.
- **The page says what is wanted, not how.** No example to run, no line to fill in. Each step says what is wrong or what is
  needed, and **Done when:** what the check looks at. Closed hints and an outline open when the learner asks. After a wrong
  Check the page says what it found. The answer comes after three wrong Checks of a step.
- **It joins chapters.** Each step needs ideas from two or more chapters of the part, or one idea used in a new way. Use only
  what the part (and the parts before it) taught, or a word from a manual that the step names.
- **A reload keeps the step, not the shop.** The page builds the shop as it is at the start of the step. **Reset** does the same.
- **It does not count.** The part is done without it, and Start and Continue never offer it.

## The words: project.html

| Part | |
|---|---|
| `intro` | What the project is, what it needs ("chapters 1 to 5"), that it has N steps on one shop and is optional, and that a reload builds the start of the step |
| `picture N` | Optional: the picture of step N, as in a lesson (JSON or a whole `<svg>`) |
| `step N` | The text of step N. End it with `<p><strong>Done when:</strong> …</p>` |
| `hint N.1`, `hint N.2`, … | Closed hints of step N, from the gentlest. They may link to a lesson (`../../lessons/5-2/`) |
| `outline N` | Optional: an `<ol>` of what to do, without the commands |
| `visitors` | Optional: the line above the row of visitors |
| `visitors N` | Optional: that line in step N, when it differs there |
| `manuals`, `done` | As in a lesson |

## What it does: project.mjs

```js
import { mountProject } from '../../project.mjs';
import { shop, web } from '../../configs.mjs';
mountProject({
  file: {},                 // the editor, for the whole project (as a lesson's fix.file), or leave it out for terminals only
  rows, said, ownErrors,    // the row of visitors, as in a lesson
  steps: [{
    scene: {...},           // the shop at the start of this step, from nothing: for a first visit, a reload and Reset
    begin: {files, setup},  // what changes on the shop as the learner left it, when they go on to this step (not step 1)
    hosts: [...], chips: [...],
    check(tools),           // a hint as HTML, or null when the step is done: the same tools as a lesson's check
    answer: '…',            // HTML, shown after three wrong Checks
    passed: '…',            // a sentence after "Step N is done."
  }, …],
});
```

`scene` of step N+1 must be what `begin` makes of a correct end of step N, so that a reload and going on give the same shop. A file in
`file` has to be in every step's `scene.files`. When `begin` writes the file, it also loads it (`setup: [['lb', RELOAD]]`); the editor
then shows the file as it is in the guest.

## Test: project.test.mjs

```js
export default {steps: [
  {first: /pattern of the first hint/, wrong: [{file, hint}, {commands, hint}], also: [{...}], solve: {...}},
  …
]};
```

For each step, `node tests/lesson.mjs pN` checks that Check gives a hint before the fix, that each wrong answer (after Reset) gets
its hint, that each way in `also` and then `solve` passes, and then goes on with the shop as `solve` left it. At the end it reloads
the page and looks at the contents page. A project is ready when its test passes three times in a row, once with `slow`, and you have
looked at the pictures in `shots/`.
