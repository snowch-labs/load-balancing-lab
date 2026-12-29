// A part's project: one shop that the learner sets up and mends in four or five steps. It follows Network Lab's
// project.mjs, on the machine of the lessons (lesson.mjs). The page lists the steps in <ol class="steps project-steps">,
// each with its text, its closed hints and its outline (build.py). The bench (the file, the visitors, the terminals,
// Check and Reset) stands in the step that the learner is at, and moves with the learner. The shop goes on from step
// to step as the learner left it. docs/writing-a-project.md explains every field.
//
// mountProject({file, rows, said, ownErrors, steps}). file, rows, said and ownErrors are as in a lesson's fix, for the whole
// project. Each step:
//   scene     the shop at the start of this step, built from nothing (scene.mjs): for the first visit, a reload and Reset
//   begin     what changes when the learner goes on from the step before, on the shop as they left it: {files, setup, after,
//             ready} as in a scene. Without it the shop goes on unchanged. Not for step 1
//   hosts, chips, check(tools), answer, passed   as in a lesson's fix
//
// Kept in this browser (progress.mjs): {stage, tries, done}. stage is how many steps have passed. The shop is not kept, so
// a later visit builds the start of the step.
import { mountSteps, reveal } from './steps.mjs';
import { mountTerminal } from './lab.mjs';
import { read, write, clear } from './progress.mjs';
import { sceneScript, leaveLine } from './scene.mjs';
import { mountStrip } from './strip.mjs';
import { fileOf, mountConfig } from './config-file.mjs';
import { machine } from './lesson.mjs';

const article = document.querySelector('article[data-lesson]'), $ = selector => article.querySelector(selector);
const ID = article.dataset.lesson, TRIES = 3, SERVERS = ['web1', 'web2', 'web3'];

export function mountProject({file: fileSpec, rows = SERVERS, said, ownErrors, steps}) {
  const {lab, tools} = machine, last = steps.length - 1, kept = read(ID);
  const record = {stage: Number.isSafeInteger(kept?.stage) ? Math.min(Math.max(kept.stage, 0), steps.length) : 0, tries: kept?.tries || 0, done: kept?.done === true};
  // Another tab can have come further: what it kept stays, also when this one saves a wrong Check.
  const save = () => {
    const other = read(ID), further = Number.isSafeInteger(other?.stage) && other.stage > record.stage;
    write(ID, {...record, ...further && {stage: other.stage, tries: other.tries || 0}, done: record.done || other?.done === true});
    dispatchEvent(new Event('lesson-progress'));
  };
  const scenes = steps.map((step, n) => ({
    id: `${ID}:${n + 1}`, label: `the shop at step ${n + 1}`, script: sceneScript(step.scene), leave: leaveLine(step.scene),
    change: n ? sceneScript({balancer: false, visitors: false, ...step.begin}) : null}));
  const form = $('.lesson-form'), bench = $('[data-bench]'), feedback = $('[data-fix-feedback]');
  const checkButton = $('[data-check]'), resetButton = $('[data-reset-network]');
  // The step that the learner is at. passed: its check has passed, and the learner has not gone on yet.
  let at = Math.min(record.stage, last), passed = record.done, checking = false, moving = false, terminal = null, list = null;

  // The visitors: one row for the whole project, which follows the step's shop.
  const stripBox = $('[data-strip=fix]'), strip = stripBox && mountStrip(stripBox, rows, said, ownErrors);
  addEventListener('scene', ({detail}) => { if (strip && detail.scene.id.startsWith(ID + ':')) strip.clear(detail.ready ? 'Here they come…' : 'Setting up the servers…'); });
  addEventListener('visitor', ({detail}) => { if (strip && lab.isUp(scenes[at])) strip.add(detail); });

  // The file: the text at the start of the step is what Undo all changes brings back.
  const fileBox = $('[data-file]'), file = fileSpec && fileOf(fileSpec), key = file && `${file.host}:${file.path}`;
  let startText = '', config = null;
  const textOf = n => { const value = steps[n].scene.files?.[key]; return (value?.text ?? value ?? '').trimEnd(); };
  if (file) {
    startText = textOf(at);
    config = mountConfig(fileBox, file, {original: () => startText,
      async guest(line) { if (!(await lab.ready()) || !(await lab.useNetwork(scenes[at]))) throw new Error('no machine'); lab.interrupt(); return lab.shell(line); },
      on: tools.on,
      reloaded() { strip?.note(`The ${file.name} was reloaded.`); reveal($('[data-reload]'), checkButton, {smooth: true}); }});
  } else {
    fileBox?.remove();
    $('[data-fix-terminals]').open = true;
  }
  // After the shop went on, the editor shows the file as it is in the guest, and that is the start of the step.
  async function loadFile() {
    if (!file) return;
    const text = (await tools.on(file.host, `cat ${file.path}`)).text.trimEnd();
    startText = text;
    config.load(text);
  }

  function say(state, html) {
    feedback.hidden = false;
    feedback.classList.toggle('is-wrong', state === 'wrong');
    feedback.innerHTML = html;
  }

  const again = $('[data-start-again]');
  again.addEventListener('click', () => { if (confirm('Start this project again? This clears the marks of its steps. Other lessons stay as they are.')) { clear(ID); location.reload(); } });

  function show() {
    if (!list) return;
    steps.forEach((step, n) => {
      const done = n < record.stage || record.done;
      list.mark(String(n + 1), done ? 'done' : '', done ? 'Done' : '');
      // A step that the learner is not at says so in place of the bench.
      list.body(String(n + 1)).querySelector('[data-later]').hidden = n <= at;
    });
    checkButton.disabled = checking || moving;
    checkButton.textContent = checking ? 'Checking…' : 'Check';
    resetButton.disabled = checking || moving;
    const on = feedback.querySelector('[data-next]');
    if (on) on.disabled = moving;
    $('[data-donebar]').hidden = !record.done;
    form.classList.toggle('is-onward', record.done);
    again.hidden = !(record.stage || record.tries || record.done);
  }
  machine.status(show);

  // What the page says once the step has passed, with the way on. A finished project also says it on a later visit.
  function tellPassed() {
    say('', `<p><strong>Step ${at + 1} is done.</strong> ${steps[at].passed}</p>`);
    if (at === last) return;
    const on = document.createElement('button');
    on.type = 'button';
    on.className = 'primary';
    on.dataset.next = '';
    on.textContent = `Go to step ${at + 2}`;
    on.addEventListener('click', goOn);
    const line = document.createElement('p');
    line.className = 'step-next';
    line.append(on);
    feedback.append(line);
  }
  // After three wrong Checks of a step its answer is there, closed, also after a reload.
  function offerAnswer() {
    if (record.tries >= TRIES) feedback.insertAdjacentHTML('beforeend', `<details class="lesson-try"><summary>Show the answer</summary>${steps[at].answer}</details>`);
  }
  // What stands under Check without a Check: that the step has passed, or the answer when it was earned, or nothing.
  function tellState() {
    if (passed) return tellPassed();
    say('', '');
    feedback.hidden = record.tries < TRIES;
    offerAnswer();
  }

  async function look() {
    if (!(await lab.useNetwork(scenes[at]))) return '<p>The servers are not running. Choose <strong>Reset</strong>, and try again.</p>';
    if (file) {
      const inFile = (await tools.on(file.host, `cat ${file.path}`)).text;
      if (config.text.trim() !== inFile.trim()) return `<p>You changed the file, but the ${file.name} has not read it. Choose <strong>Reload</strong> first.</p>`;
    }
    return steps[at].check({...tools, wrong: record.tries, text: config?.text});
  }

  async function check() {
    if (checking || moving) return;
    if (!lab.booted) return say('wrong', lab.notReady());
    checking = true;
    lab.interrupt();
    show();
    say('', 'Checking… This can take some seconds.');
    const hint = await look().catch(error => { console.warn(error); return '<p>The check did not run. Choose <strong>Reset</strong>, and try again.</p>'; });
    checking = false;
    if (!hint) {
      // Check goes away, so a learner on the keyboard goes on to the button that takes its place.
      const onCheck = document.activeElement === checkButton || document.activeElement === document.body;
      passed = true;
      record.stage = Math.max(record.stage, at + 1);
      record.tries = 0;
      record.done = record.done || at === last;
      save();
      tellPassed();
      if (onCheck) feedback.querySelector('[data-next]')?.focus({preventScroll: true});
    } else {
      record.tries++;
      save();
      say('wrong', `<p><strong>Step ${at + 1} is not done yet.</strong></p>${hint}`);
      offerAnswer();
    }
    show();
  }

  async function goOn() {
    if (moving) return;
    moving = true;
    show();
    const from = scenes[at];
    lab.interrupt();
    at++;
    passed = false;
    place();
    list.open(String(at + 1), {focus: true});
    list.body(String(at + 1)).closest('.step').scrollIntoView({block: 'start'});
    if (await lab.goOn(from, scenes[at])) await loadFile();
    moving = false;
    show();
  }

  async function reset() {
    if (!lab.booted || checking || moving) return;
    moving = true;
    show();
    lab.interrupt();
    lab.forget();
    const built = await lab.useNetwork(scenes[at]);
    startText = file ? textOf(at) : '';
    config?.reset();
    terminal.clear(built ? `The shop was set up again as it was at the start of step ${at + 1}.` : 'The shop could not be set up. Choose Reset to try again.');
    // The last hint was about the shop that is gone. A step that had passed is still passed.
    tellState();
    moving = false;
    show();
  }

  // The bench stands in the step that the learner is at, with the hosts of this step.
  function place() {
    const step = steps[at];
    list.body(String(at + 1)).append(bench);
    // The line above the visitors: the step's own (a part `visitors N`), or the project's.
    const line = stripBox?.querySelector('.strip-title'), own = list.body(String(at + 1)).querySelector('template[data-visitors-line]');
    if (line) { line.dataset.usual ??= line.innerHTML; line.innerHTML = own ? own.innerHTML : line.dataset.usual; }
    terminal = mountTerminal($('[data-terminal=fix]'), {lab, hosts: step.hosts, network: scenes[at], chips: step.chips ?? [], label: `Terminal output, step ${at + 1}`});
    tellState();
    show();
  }

  list = mountSteps(form, {ids: steps.map((step, n) => String(n + 1))});
  steps.forEach((step, n) => {
    const note = document.createElement('p');
    note.className = 'step-later';
    note.dataset.later = '';
    note.textContent = `The servers for this step start when step ${n} has passed.`;
    list.body(String(n + 1)).append(note);
  });
  checkButton.addEventListener('click', check);
  resetButton.addEventListener('click', reset);
  place();
  // A first visit begins at step 1, and a later one at the learner's step.
  list.open(String(at + 1), {scroll: at > 0});
  lab.ready().then(running => running && lab.useNetwork(scenes[at]));
  lab.boot();
}
