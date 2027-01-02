// Goes through lessons in headless Chromium as a learner does, with each lesson's N.test.mjs (docs/writing-a-chapter.md).
//   node tests/lesson.mjs 6               every page of chapter 6, at 390 px, light, and at 1200 px, dark
//   node tests/lesson.mjs 6-1 phone       one page, one size. More words: wide, light, dark, slow (half speed, about a phone)
//   node tests/lesson.mjs p2              the project of part 2, with projects/FOLDER/project.test.mjs (docs/writing-a-project.md)
// Pictures of each step go to shots/. Needs `python3 build.py` first.
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('..', import.meta.url).pathname, site = root + '.work/web/', args = process.argv.slice(2), [what] = args, has = word => args.includes(word);
const slower = has('slow') ? 2 : 1, sizes = has('phone') ? ['phone'] : has('wide') ? ['wide'] : ['phone', 'wide'];
const types = {html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm', svg: 'image/svg+xml'};
const server = http.createServer((request, response) => {
  let file = site + decodeURIComponent(new URL(request.url, 'http://x').pathname);
  if (file.endsWith('/')) file += 'index.html';
  if (file.includes('..') || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { response.writeHead(404); return response.end(); }
  response.writeHead(200, {'Content-Type': types[file.split('.').pop()] ?? 'application/octet-stream'});
  fs.createReadStream(file).pipe(response);
}).listen(0);
const base = `http://localhost:${server.address().port}/load-balancing-lab/`;
const project = /^p(\d)$/.exec(what) && JSON.parse(fs.readFileSync(root + 'plan.json')).parts[+what.slice(1) - 1].project;
const [chapter, one] = project ? [what, 'project'] : what.split('-'), folder = project ? null : fs.readdirSync(root + 'chapters').find(name => +name.slice(0, 2) === +chapter);
const pages = one ? [one] : fs.readdirSync(`${root}chapters/${folder}`).filter(name => /^(\d+|task)\.html$/.test(name)).map(name => name.replace('.html', '')).sort();
fs.mkdirSync(root + 'shots', {recursive: true});
const browser = await chromium.launch(process.env.CHROMIUM ? {executablePath: process.env.CHROMIUM, args: ['--no-sandbox']} : {});
let failed = 0;

async function go(name, size) {
  const theme = has('dark') ? 'dark' : has('light') ? 'light' : size === 'phone' ? 'light' : 'dark', label = `${chapter}-${name} ${size} ${theme}`;
  const plan = (await import(project ? `${root}projects/${project.folder}/project.test.mjs` : `${root}chapters/${folder}/${name}.test.mjs`)).default;
  const context = await browser.newContext({viewport: size === 'phone' ? {width: 390, height: 780} : {width: 1200, height: 900}, colorScheme: theme, isMobile: size === 'phone', hasTouch: size === 'phone'});
  const page = await context.newPage(), $ = selector => page.locator(selector).first(), ms = n => n * slower;
  const ok = (good, text) => { console.log(good ? 'ok   ' : 'FAIL ', label, text); if (!good) failed++; };
  page.on('pageerror', error => ok(false, 'page error: ' + error.message));
  page.on('console', message => { if (['error', 'warning'].includes(message.type()) && !/AudioContext|favicon/.test(message.text())) ok(false, 'console: ' + message.text().slice(0, 1500)); });
  page.on('dialog', dialog => dialog.accept());
  if (slower > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', {rate: slower});
  const shot = step => page.screenshot({path: `${root}shots/${chapter}-${name}-${size}-${theme}-${step}.png`});
  const text = selector => $(selector).innerText();
  const until = (selector, pattern, limit = 90000) => page.waitForFunction(([s, p, f]) => new RegExp(p, f).test(document.querySelector(s)?.innerText), [selector, pattern.source, pattern.flags], {timeout: ms(limit), polling: 200});
  const settled = () => page.waitForFunction(() => !/Setting up|Starting|Downloading/.test(document.querySelector('[data-machine-text]').textContent), null, {timeout: ms(90000)});
  const check = async () => { await settled(); await $('[data-check]').click(); await page.waitForFunction(() => /\S/.test(document.querySelector('[data-fix-feedback]').innerText) && !/^Checking/.test(document.querySelector('[data-fix-feedback]').innerText), null, {timeout: ms(90000)}); return text('[data-fix-feedback]'); };
  async function type(host, command) {
    if (!await $('#term-fix form').isVisible()) await $('[data-fix-terminals] summary').click();
    await page.locator('#term-fix .term-tabs button').filter({hasText: new RegExp(`^${host}(?!\\w)`)}).click();
    await page.waitForFunction(() => !document.querySelector('#term-fix [data-term-run]').disabled, null, {timeout: ms(60000)});
    await $('#term-fix .term-input').fill(command);
    await $('#term-fix [data-term-run]').click();
    await page.waitForFunction(() => !document.querySelector('#term-fix [data-term-run]').disabled, null, {timeout: ms(90000)});
  }
  // An answer: a changed file, which is loaded, or commands in the terminals. Reset first, so that each stands alone.
  async function answer({file, commands = [], says, line}) {
    if (file) {
      const now = await $('#config').inputValue(), next = typeof file === 'function' ? file(now) : file;
      if (next === now) ok(false, 'the test did not change the file');
      await $('#config').fill(next);
      await $('[data-reload]').click();
      await until('[data-file-output]', says ?? /Reloaded\./);
      if (line) ok((await text('[data-file-output]')).includes(`Go to line ${line}`), `a mistake leads to line ${line}`);
    }
    for (const [host, command] of commands) await type(host, command);
  }
  // A chip that step 3 asks the learner to tap, in Try it, on a host. Gives the output of that command alone.
  async function tap(host, command) {
    if (!await $('#term-example form').isVisible()) await $('.lesson-try summary').click();
    await page.locator('#term-example .term-tabs button').filter({hasText: new RegExp(`^${host}(?!\\w)`)}).click();
    await page.waitForFunction(() => !document.querySelector('#term-example [data-term-run]').disabled, null, {timeout: ms(60000)});
    const chips = page.locator('#term-example .term-chips button'), at = (await chips.allTextContents()).indexOf(command), line = `${host}# ${command}`;
    if (at < 0) return ok(false, `Try it has a chip for: ${command}`), '';
    const count = () => page.evaluate(line => document.querySelector('#term-example .term-out').innerText.split(line).length - 1, line);
    const before = await count();
    await chips.nth(at).click();
    await page.waitForFunction(([line, n]) => document.querySelector('#term-example .term-out').innerText.split(line).length - 1 > n
      && !document.querySelector('#term-example [data-term-run]').disabled, [line, before], {timeout: ms(90000), polling: 200});
    return (await $('#term-example .term-out').innerText()).split(line).pop();
  }
  const reset = async () => { await $('[data-reset-network]').click(); await page.waitForTimeout(500); await page.waitForFunction(() => !document.querySelector('[data-reset-network]').disabled, null, {timeout: ms(90000)}); };
  // A project: each step fails before its fix, gives each wrong answer its hint, passes each way, and goes on from the solve.
  async function goThrough() {
    await page.goto(`${base}projects/${project.folder}/`);
    if (await page.locator('[data-lesson-manuals]').count()) ok(await $('#manuals-open').waitFor({timeout: ms(20000)}).then(() => true, () => false), 'the header has Manuals');
    for (const [n, step] of plan.steps.entries()) {
      const at = `step ${n + 1}:`;
      await page.waitForFunction(() => /are running/.test(document.querySelector('[data-machine-text]').textContent), null, {timeout: ms(120000)});
      await settled();
      ok(await page.locator(`[data-step="${n + 1}"] [data-bench]`).count() === 1, `${at} the bench stands in the step`);
      await shot(`${n + 1}-start`);
      const first = await check();
      ok(/not done yet/.test(first), `${at} before the fix, Check gives a hint: ` + first.slice(0, 160).replace(/\n+/g, ' '));
      if (step.first) ok(step.first.test(first), `${at} the first hint is the expected one`);
      for (const one of step.wrong ?? []) {
        await reset();
        await answer(one);
        const said = await check();
        ok(/not done yet/.test(said) && (!one.hint || one.hint.test(said)), `${at} a wrong answer gets its hint: ` + said.slice(0, 160).replace(/\n+/g, ' '));
      }
      for (const [i, solve] of [...(step.also ?? []), step.solve].entries()) {
        await reset();
        await answer(solve);
        const said = await check();
        ok(/is done\./.test(said) && !await page.locator('[data-fix-feedback].is-wrong').count(), `${at} ${i < (step.also ?? []).length ? 'another way passes' : 'the fix passes'}: ` + said.slice(0, 120).replace(/\n+/g, ' '));
      }
      await shot(`${n + 1}-passed`);
      if (n < plan.steps.length - 1) await $('[data-next]').click();
    }
    ok(await page.locator('[data-donebar]').isVisible(), 'the project is marked done');
    ok(!await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), 'nothing is wider than the screen at the end');
    await page.reload();
    await page.waitForSelector('.step button', {timeout: ms(20000)});
    ok(await page.locator('[data-donebar]').isVisible(), 'after a reload the project is still done');
    await page.goto(base);
    ok(/Done/.test(await page.locator(`[data-project="${project.id}"] [data-state]`).textContent()), 'the contents page shows the project as done');
  }
  if (project) {
    try { await goThrough(); } catch (error) { ok(false, error.message.split('\n')[0]); await shot('failed').catch(() => {}); }
    return context.close();
  }
  try {
    await page.goto(`${base}lessons/${chapter}-${name}/`);
    if (await page.locator('[data-lesson-manuals]').count()) ok(await $('#manuals-open').waitFor({timeout: ms(20000)}).then(() => true, () => false), 'the header has Manuals');
    if (name !== 'task') {
      await page.waitForSelector('.step button', {timeout: ms(20000)});
      await shot('1-read');
      if (plan.guess) await $(`[data-choices] input[value=${plan.guess}]`).check({force: true});
      await $('[data-go-run]').click();
      await page.waitForSelector('[data-after-run]:not([hidden])', {timeout: ms(150000)});
      await shot('2-run');
      ok(await page.locator('[data-odd]').count() === 0, 'the run is a usual one: ' + (await text('[data-verdict]')).slice(0, 100).replace(/\n/g, ' '));
      if (plan.output) ok(plan.output.test(await text('[data-output]')), 'the output is as expected');
      await $('[data-go-why]').click();
      await shot('3-why');
      // Step 3 shows no output kept from an earlier run (shared rule CDG-203). The lines of the learner's run that it shows are
      // lines of this run's output, and each command that it asks the learner to tap gives what it says (N.test.mjs: lines, taps).
      const mine = await $('[data-your-lines]').isVisible() ? (await text('[data-your-lines]')).split('\n').filter(line => line.trim()) : [];
      if (plan.lines || mine.length) {
        const output = await text('[data-output]');
        ok(mine.length === (plan.lines ?? mine.length) && mine.every(line => output.includes(line)), `step 3 shows ${mine.length} lines, each from this run`);
      }
      const seen = [], words = await text('[data-explain]'), quoted = (await page.locator('[data-explain] pre, [data-explain] code').allInnerTexts()).map(one => one.trim());
      for (const one of plan.taps ?? []) {
        if (one.wait) { await page.waitForTimeout(ms(one.wait)); continue; }
        // Step 3 names the command that it asks the learner to tap: as a block or code of its own, or as "the command that begins with WORD".
        const named = quoted.includes(one.tap) || new RegExp(`begins with ${one.tap.split(' ')[0].replace(/\W/g, '\\$&')}\\b`).test(words);
        ok(named, `step 3 names the command to tap: ${one.tap.slice(0, 60)}`);
        const said = await tap(one.on, one.tap);
        if (one.shows) ok(typeof one.shows === 'function' ? one.shows(said, seen) : one.shows.test(said), `tapped on ${one.on}, step 3 holds: ${one.tap.slice(0, 60)} gave ${said.trim().slice(0, 100).replace(/\n+/g, ' | ')}`);
        seen.push(said);
      }
      if (plan.taps) await shot('3-tapped');
      // After a reload, step 3 still shows the sentence and the lines of the learner's run.
      if (plan.lines) {
        const sentence = await text('[data-your-run]'), before = await text('[data-your-lines]');
        await page.reload();
        await page.waitForSelector('.step button', {timeout: ms(20000)});
        await $('[data-step="why"] .step-title').scrollIntoViewIfNeeded();
        const after = await $('[data-your-lines]').isVisible() ? await text('[data-your-lines]') : '';
        ok(after === before && await text('[data-your-run]') === sentence, 'after a reload, step 3 still shows the lines of this run');
        await shot('3-why-reloaded');
        // Progress saved before the page kept the run's lines: step 3 asks for another run, and does not point at nothing.
        await page.evaluate(() => { const key = 'load-balancing:lesson:' + document.querySelector('article[data-lesson]').dataset.lesson, record = JSON.parse(localStorage.getItem(key)); delete record.told; localStorage.setItem(key, JSON.stringify(record)); });
        await page.reload();
        await page.waitForSelector('.step button', {timeout: ms(20000)});
        ok(/choose Run in step 2 once more/.test(await text('[data-your-run]')) && !await $('[data-your-lines]').isVisible(), 'with older saved progress, step 3 asks for another run');
      }
      ok(!await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), 'nothing is wider than the screen');
      await $('[data-go-fix]').click();
    }
    await page.waitForFunction(() => /are running/.test(document.querySelector('[data-machine-text]').textContent), null, {timeout: ms(90000)});
    await settled();
    await shot('4-fix');
    const first = await check();
    ok(/Not |not |No |Wrong/.test(first) && !(await page.locator('[data-donebar]').isVisible()), 'before the fix, Check gives a hint: ' + first.slice(0, 160).replace(/\n+/g, ' '));
    for (const one of plan.wrong ?? []) {
      await reset();
      await answer(one);
      if (one.hint) { const said = await check(); ok(one.hint.test(said), 'a wrong answer gets its hint: ' + said.slice(0, 160).replace(/\n+/g, ' ')); }
    }
    for (const [i, solve] of [plan.solve, ...(plan.also ?? [])].entries()) {
      await reset();
      await answer(solve);
      const said = await check();
      ok(!/Not fixed|did not run/.test(said) && !await page.locator('[data-fix-feedback].is-wrong').count(), `${i ? 'another way passes' : 'the fix passes'}: ` + said.slice(0, 120).replace(/\n+/g, ' '));
    }
    if (plan.answer) {
      await $('#answer').fill(plan.answer);
      await $('[data-question] button[type=submit]').click();
      ok(!await page.locator('[data-question-feedback].is-wrong').count(), 'the answer from the manual is right');
    }
    ok(await page.locator('[data-donebar]').isVisible(), 'the page is marked done');
    await shot('5-done');
    ok(!await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), 'nothing is wider than the screen at the end');
  } catch (error) { ok(false, error.message.split('\n')[0]); await shot('failed').catch(() => {}); }
  await context.close();
}
// Two at a time: more would slow each other down, and lessons watch real time.
const jobs = pages.flatMap(name => sizes.map(size => () => go(name, size)));
await Promise.all([0, 1].map(async () => { while (jobs.length) await jobs.shift()(); }));
await browser.close();
server.close();
console.log(failed ? `${failed} failed` : 'every lesson passed');
process.exit(failed ? 1 : 0);
