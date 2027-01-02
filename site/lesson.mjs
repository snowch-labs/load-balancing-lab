// A lesson in four steps, or a chapter's task. A lesson's own module calls mountLesson({...}), a task's mountTask({...}).
// docs/writing-a-chapter.md explains every field. The page's text comes from the lesson's .html file (build.py).
import { mountSteps, reveal } from './steps.mjs';
import { createLab, mountTerminal } from './lab.mjs';
import { read, write, clear } from './progress.mjs';
import { sceneScript, leaveLine } from './scene.mjs';
import { mountStrip } from './strip.mjs';
import { fileOf, mountConfig } from './config-file.mjs';

const article = document.querySelector('article[data-lesson]'), $ = selector => article.querySelector(selector);
const ID = article.dataset.lesson, TRIES = 3, SERVERS = ['web1', 'web2', 'web3'];
const esc = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const record = {...read(ID)}, save = () => { write(ID, record); dispatchEvent(new Event('lesson-progress')); };

// ---- The machine, and what every lesson can ask it ----
let onStatus = () => {};
const machineBox = $('[data-machine]'), machineText = $('[data-machine-text]'), meter = $('[data-machine-meter]');
const lab = createLab({base: new URL('machine/', import.meta.url), status(message, part) {
  machineText.textContent = message;
  meter.hidden = part == null;
  if (part != null) meter.style.setProperty('--part', Math.round(100 * part) + '%');
  machineBox.classList.toggle('is-ready', lab?.booted === true);
  onStatus();
}});
const on = (host, command) => lab.shell(lab.onHost(host, command + (/2>|\|\s*tail/.test(command) ? '' : ' 2>&1')));
// What HAProxy says of its servers: {web1: 'UP', web2: 'DOWN', web3: 'no check'}. backend: its name, when there are several.
async function stat(backend, {host = 'lb', field = 'status'} = {}) {
  // On a slow device the answer can come later than the half second that socat waits, and then nothing is printed: wait longer, and ask again.
  let rows = [];
  for (let i = 0; i < 4 && !rows.some(row => row[0].startsWith('# ')); i++)
    rows = (await on(host, '[ ! -S /run/haproxy.sock ] || echo "show stat" | socat -t 10 stdio /run/haproxy.sock')).text.trim().split('\n').map(line => line.split(','));
  const names = (rows.find(row => row[0].startsWith('# ')) ?? []).map(name => name.replace('# ', '')), at = names.indexOf(field);
  return Object.fromEntries(rows.filter(row => !/^(#|FRONTEND|BACKEND)/.test(row[1] ?? '#') && row[1] !== 'svname' && (!backend || row[0] === backend)).map(row => [row[1], row[at]]));
}
const watchers = new Set();
addEventListener('visitor', ({detail}) => { for (const watcher of watchers) watcher(detail); });
// Collects visitors until enough(list) is true, or the time (ms) is up. A number means that many.
function visitors(enough, limit = 45000) {
  const done = typeof enough === 'number' ? list => list.length >= enough : enough;
  return new Promise(resolve => {
    const list = [], end = () => { watchers.delete(look); clearTimeout(timer); resolve(list); };
    const look = visitor => { list.push(visitor); if (done(list)) end(); };
    const timer = setTimeout(end, limit);
    watchers.add(look);
  });
}
const tools = {on, stat, visitors, pause, guest: line => lab.shell(line)};
// What a part's project (project.mjs) shares with the lessons: the machine, the tools of a check, and the line of the machine.
export const machine = {lab, tools, status(show) { onStatus = show; }};

function sceneOf(id, label, scene) {
  return {id, label, script: sceneScript(scene), leave: leaveLine(scene), visitors: scene?.visitors !== false};
}
// The row of visitors of one scene. rows: its rows, when they are not the three web servers.
function stripFor(name, scene, rows = SERVERS, said, own) {
  const element = $(`[data-strip=${name}]`);
  if (!element) return null;
  if (!scene.visitors) { element.hidden = true; return null; }
  const strip = mountStrip(element, rows, said, own);
  addEventListener('scene', ({detail}) => { if (detail.scene.id === scene.id) strip.clear(detail.ready ? 'Here they come…' : 'Setting up the servers…'); });
  addEventListener('visitor', ({detail}) => { if (lab.isUp(scene)) strip.add(detail); });
  return strip;
}

// ---- The part to fix: a file, terminals or both, and the check ----
function mountFix(fix, {changed, passedNow}) {
  const scene = sceneOf(ID + ':fix', 'the shop to fix', fix.scene), strip = stripFor('fix', scene, fix.rows, fix.said, fix.ownErrors);
  const terminal = mountTerminal($('[data-terminal=fix]'), {lab, hosts: fix.hosts, network: scene, chips: fix.chips ?? [], label: 'Terminal output, the shop to fix'});
  const fileBox = $('[data-file]'), file = fix.file && fileOf(fix.file);
  let config = null;
  if (file) {
    const kept = fix.scene.files?.[`${file.host}:${file.path}`];
    config = mountConfig(fileBox, file, {original: (kept?.text ?? kept).trimEnd(),
      async guest(line) { if (!(await lab.ready()) || !(await lab.useNetwork(scene))) throw new Error('no machine'); lab.interrupt(); return lab.shell(line); },
      on,
      reloaded() { strip?.note(`The ${file.name} was reloaded.`); if (strip) reveal($('[data-reload]'), checkButton, {smooth: true}); }});
  } else fileBox?.remove();
  if (!file) $('[data-fix-terminals]').open = true;
  const feedback = $('[data-fix-feedback]'), checkButton = $('[data-check]'), resetButton = $('[data-reset-network]');
  let checking = false, wrong = 0;
  const say = (bad, html) => { feedback.hidden = false; feedback.classList.toggle('is-wrong', bad); feedback.innerHTML = html; };
  const passed = `<strong>${fix.word ?? 'Fixed.'}</strong> ${fix.passed}`;
  async function look() {
    if (!(await lab.useNetwork(scene))) return '<p>The servers are not running. Choose <strong>Reset</strong>, and try again.</p>';
    if (file) {
      const inFile = (await on(file.host, `cat ${file.path}`)).text;
      if (config.text.trim() !== inFile.trim()) return `<p>You changed the file, but the ${file.name} has not read it. Choose <strong>Reload</strong> first.</p>`;
    }
    return fix.check({...tools, wrong, text: config?.text});
  }
  checkButton.addEventListener('click', async () => {
    if (checking) return;
    if (!lab.booted) return say(true, lab.notReady());
    checking = true;
    lab.interrupt();
    show();
    say(false, 'Checking…');
    const hint = await look().catch(error => { console.warn(error); return '<p>The check did not run. Choose <strong>Reset</strong>, and try again.</p>'; });
    checking = false;
    if (!hint) { say(false, passed); passedNow(); } else {
      wrong++;
      say(true, `<p><strong>${fix.notYet ?? 'Not fixed yet.'}</strong></p>${hint}` + (wrong >= TRIES ? `<details class="lesson-try"><summary>Show the answer</summary>${fix.answer}</details>` : ''));
    }
    show();
    changed();
  });
  resetButton.addEventListener('click', async () => {
    if (!lab.booted || checking) return;
    resetButton.disabled = true;
    lab.interrupt();
    config?.reset();
    lab.forget();
    await lab.useNetwork(scene);
    terminal.clear('Everything was set up again.');
    if (!record.fixed) feedback.hidden = true;
    resetButton.disabled = false;
  });
  if (record.fixed) say(false, passed);
  function show() { checkButton.disabled = checking; checkButton.textContent = checking ? 'Checking…' : 'Check'; $('[data-donebar]').hidden = !record.done; }
  show();
  return {scene, show};
}
function mountAgain() {
  const again = $('[data-start-again]');
  again.addEventListener('click', () => { if (confirm('Start again? This clears your answers and the done mark of this page.')) { clear(ID); location.reload(); } });
  return () => { again.hidden = !(record.guess || record.ran || record.fixed || record.answered || record.done); };
}

// ---- A chapter's task: something to fix, and perhaps a question whose answer is in a manual ----
export function mountTask({fix, question}) {
  const complete = () => Boolean(record.fixed && (!question || record.answered));
  const again = mountAgain();
  const part = mountFix(fix, {changed: () => show(), passedNow() { record.fixed = true; record.done = complete(); save(); }});
  const box = $('[data-question]');
  if (question) {
    const input = box.querySelector('input'), reply = box.querySelector('[data-question-feedback]');
    let wrong = 0;
    const say = (good, html) => { reply.hidden = false; reply.classList.toggle('is-wrong', !good); reply.innerHTML = html; };
    box.querySelector('form').addEventListener('submit', event => {
      event.preventDefault();
      const typed = input.value.trim().replace(/\s+/g, ' ').toLowerCase();
      if (!typed) return;
      if (question.accept.test(typed)) { record.answered = true; record.done = complete(); save(); say(true, question.right); } else {
        wrong++;
        say(false, (question.replies?.find(([pattern]) => pattern.test(typed))?.[1] ?? question.other) + (wrong >= TRIES ? `<details class="lesson-try"><summary>Show the answer</summary>${question.answer}</details>` : ''));
      }
      show();
    });
    if (record.answered) say(true, question.right);
  } else box?.remove();
  function show() { part.show(); again(); article.querySelector('.lesson-form').classList.toggle('is-onward', Boolean(record.done)); }
  onStatus = show;
  show();
  lab.ready().then(running => running && lab.useNetwork(part.scene));
  lab.boot();
}

export function mountLesson({right, example, fix}) {
  const form = $('.lesson-form'), run = example.run, scene = sceneOf(ID + ':example', 'the shop', example.scene);
  const strip = stripFor('example', scene, example.rows, example.said, example.ownErrors), stripBox = $('[data-strip=example]'), output = $('[data-output]');
  const choices = [...article.querySelectorAll('[data-choices] input')], again = mountAgain();
  let steps = null, part = null, running = false, ranHere = false, odd = '';
  if (run.shows || run.then) output.closest('[data-output-box]').hidden = false;
  const stripHome = stripBox.parentElement;
  steps = mountSteps(form, {changed(step) {
    (step === 'why' ? $('[data-strip-slot]') : stripHome).append(stripBox);
    if (step && step !== record.step) { record.step = step; save(); }
    if (lab.booted && step && part && !running) lab.useNetwork(step === 'fix' ? part.scene : scene);
  }});
  for (const input of choices) {
    input.checked = input.value === record.guess;
    input.addEventListener('change', () => { record.guess = input.value; save(); show(); });
  }
  const runButton = $('[data-run]'), verdict = $('[data-verdict]'), afterRun = $('[data-after-run]'), place = run.shows || run.then ? output : stripBox;

  // The run: the lesson's command on its host. With run.until it is watched through the visitors: before(list) says when the
  // command may run, until(list, seconds) when enough was seen. With run.shows the output decides whether the run was usual.
  async function runExample() {
    if (running) return;
    running = true;
    odd = '';
    if (run.fresh && !run.until) lab.forget();
    show();
    reveal(place, place);
    if (!(await lab.ready())) { machineText.textContent = lab.notReady(); running = false; return show(); }
    lab.interrupt();
    if ((ranHere || run.fresh) && run.until) lab.forget();
    if (!(await lab.useNetwork(scene))) { running = false; return show(); }
    if (run.until) await visitors(run.before ?? 6, 30000);
    if (run.note) strip?.note(run.note);
    const from = performance.now(), watched = run.until ? visitors(list => run.until(list, (performance.now() - from) / 1000), run.limit ?? 60000) : null;
    const prompt = `<span class="term-cmd">${run.on}# ${esc(run.command)}</span>\n`;
    output.innerHTML = run.shows ? prompt : '';
    const result = await lab.shell(lab.onHost(run.on, run.command), run.shows ? text => { output.innerHTML = prompt + esc(text); } : undefined);
    const list = watched ? await watched : [];
    // run.then: commands that show how things are after the run, on any host. Their output follows.
    for (const [host, command] of run.then ?? [])
      output.innerHTML += `<span class="term-cmd">${host}# ${esc(command)}</span>\n` + esc((await lab.shell(lab.onHost(host, command))).text);
    const told = run.after ? await run.after({...tools, text: result.text, list, seconds: () => (performance.now() - from) / 1000}) ?? {} : {};
    if (run.shows && !run.shows.test(result.text)) odd = run.odd ?? 'This run does not show what the question is about. If you changed something, choose Run once more.';
    if (told.odd) odd = told.odd;
    if (run.shows && odd) lab.forget();
    // Kept with the progress, so that step 3 still shows them after a reload.
    record.told = {text: told.text ?? '', lines: told.lines ?? '', odd};
    yourRun();
    running = false;
    ranHere = record.ran = record.marked = true;
    save();
    show();
    reveal(place, afterRun, {smooth: true});
  }

  // The sentence about the learner's run, and told.lines: lines of that run's output that step 3 explains, shown there in place of
  // a stored copy (CDG-203).
  // Progress saved before the page kept them has ran and no told: then the sentence asks for another run.
  function yourRun() {
    const {text = '', lines = ''} = record.told ?? (record.ran && run.after ? {text: 'To see your own run here, choose Run in step 2 once more.'} : {});
    const line = $('[data-your-run]'), block = $('[data-your-lines]');
    line.hidden = !text;
    line.textContent = text;
    block.hidden = !lines;
    block.textContent = lines;
  }
  yourRun();
  // An unusual run stays marked as one after a reload.
  odd = record.told?.odd ?? '';

  mountTerminal($('[data-terminal=example]'), {lab, hosts: example.hosts, network: scene, chips: example.chips ?? [], label: 'Terminal output, the example'});
  part = mountFix(fix, {changed: () => show(), passedNow() { record.fixed = record.done = true; save(); }});

  function show() {
    if (!steps || !part) return;
    const marked = Boolean(record.marked), guess = record.guess ?? null;
    steps.mark('read', marked && guess ? (guess === right ? 'done' : 'missed') : '',
      marked ? (guess === right ? 'Right' : guess ? 'Not right' : 'Answer: ' + right) : guess ? `Your guess: ${guess}` : '');
    steps.mark('run', record.ran ? 'done' : '', record.ran ? 'Done' : '');
    steps.mark('fix', record.done ? 'done' : '', record.done ? 'Lesson done' : '');
    for (const input of choices) {
      const label = input.closest('.lesson-choice'), answer = input.value === right, mine = input.value === guess;
      label.querySelector('.lesson-verdict')?.remove();
      label.classList.toggle('is-answer', marked && answer);
      label.classList.toggle('is-guess', marked && mine && !answer);
      input.disabled = marked;
      if (!marked || (!answer && !mine)) continue;
      const line = document.createElement('span');
      line.className = 'lesson-verdict';
      line.textContent = answer && mine ? 'Your guess was right' : answer ? 'This is the answer' : 'Your guess';
      label.append(line);
    }
    $('[data-go-run]').textContent = marked ? 'Go to the result' : guess ? 'Run it' : 'Skip the guess, and run it';
    runButton.textContent = running ? 'Running…' : lab.booted || lab.failed ? 'Run' : 'Run (the servers are starting)';
    runButton.disabled = $('[data-try-again]').disabled = running;
    runButton.classList.toggle('primary', !ranHere);
    afterRun.hidden = !ranHere || running;
    verdict.hidden = !marked || running;
    verdict.classList.toggle('is-wrong', Boolean(guess) && guess !== right);
    if (marked) verdict.innerHTML = article.querySelector(`template[data-feedback="${guess ?? ''}"]`).innerHTML + (odd ? ` <span data-odd>${odd}</span>` : '');
    $('[data-need-run]').hidden = Boolean(record.ran);
    $('[data-explain]').hidden = !record.ran;
    form.classList.toggle('is-onward', Boolean(record.done));
    part.show();
    again();
  }
  const go = (button, step, then = () => {}) => $(button).addEventListener('click', () => { steps.open(step, {focus: true}); then(); });
  go('[data-go-run]', 'run', () => { if (!record.marked && !ranHere) runExample(); });
  go('[data-go-why]', 'why');
  go('[data-go-run-step]', 'run');
  go('[data-go-fix]', 'fix');
  runButton.addEventListener('click', runExample);
  $('[data-try-again]').addEventListener('click', () => {
    record.marked = false;
    record.guess = undefined;
    for (const input of choices) input.checked = false;
    save();
    show();
    steps.open('read', {focus: true});
  });
  onStatus = show;
  show();
  steps.open(['read', 'run', 'why', 'fix'].includes(record.step) ? record.step : 'read');
  lab.ready().then(ok => ok && !running && lab.useNetwork(steps.current === 'fix' ? part.scene : scene));
  lab.boot();
}
