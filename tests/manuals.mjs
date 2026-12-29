// Goes through the manual set as a learner does, in headless Chromium: the entry of lesson 6.1 in the Manuals panel, `man` in
// its terminal, and the set's own page, at 390 px and 1200 px, light and dark. Then every page of the set, on a phone.
//   node tests/manuals.mjs      Pictures go to shots/. Needs `python3 -B build.py` first.
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('..', import.meta.url).pathname, site = root + '.work/web/';
const types = {html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm', svg: 'image/svg+xml'};
const server = http.createServer((request, response) => {
  let file = site + decodeURIComponent(new URL(request.url, 'http://x').pathname);
  if (file.endsWith('/')) file += 'index.html';
  if (file.includes('..') || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { response.writeHead(404); return response.end(); }
  response.writeHead(200, {'Content-Type': types[file.split('.').pop()] ?? 'application/octet-stream'});
  fs.createReadStream(file).pipe(response);
}).listen(0);
const base = `http://localhost:${server.address().port}/load-balancing-lab/`;
const pages = JSON.parse(fs.readFileSync(site + 'load-balancing-lab/manuals/index.json')).pages.map(page => page.id);
fs.mkdirSync(root + 'shots', {recursive: true});
const browser = await chromium.launch(process.env.CHROMIUM ? {executablePath: process.env.CHROMIUM, args: ['--no-sandbox']} : {});
let failed = 0;
async function open(label, phone, theme) {
  const context = await browser.newContext({viewport: phone ? {width: 390, height: 780} : {width: 1200, height: 900}, colorScheme: theme, isMobile: phone, hasTouch: phone});
  const page = await context.newPage();
  const ok = (good, text) => { console.log(good ? 'ok   ' : 'FAIL ', label, text); if (!good) failed++; };
  page.on('pageerror', error => ok(false, 'page error: ' + error.message));
  page.on('console', message => { if (['error', 'warning'].includes(message.type()) && !/AudioContext|favicon/.test(message.text())) ok(false, 'console: ' + message.text().slice(0, 500)); });
  // The part that a link leads to is marked, and it is in view, below the panel's own heading.
  const at = (name, anchor) => page.waitForFunction(([name, anchor]) => {
    const part = document.querySelector(`[data-page="${name}"]`)?.querySelector(`[id="${anchor}"]`), box = part?.getBoundingClientRect();
    return part?.matches('.is-target') && box.top >= 0 && box.bottom <= innerHeight;
  }, [name, anchor], {timeout: 15000});
  const fits = async text => ok(await page.evaluate(() => {
    const panel = document.querySelector('#manuals-dialog');
    return document.documentElement.scrollWidth <= innerWidth && (!panel || panel.scrollWidth <= panel.clientWidth + 1);
  }), `${text}: nothing is wider than the screen`);
  return {context, page, ok, at, fits, shot: name => page.screenshot({path: `${root}shots/manuals-${label.replace(/ /g, '-')}-${name}.png`})};
}

async function learner(phone, theme) {
  const label = `${phone ? 'phone' : 'wide'} ${theme}`, {context, page, ok, at, fits, shot} = await open(label, phone, theme);
  try {
    await page.goto(base + 'lessons/6-1/');
    await page.locator('#manuals-open').click();
    await page.locator('[data-manual-view] .manual-pages').waitFor().catch(() => {});
    await shot('1-panel');
    await page.locator('[data-read-page="haproxy-5.2"]').click();
    await at('haproxy-5.2', 'check');
    ok(true, 'the entry of lesson 6.1 opens "check" in HAProxy\'s manual');
    await fits('the page in the panel');
    await shot('2-check');
    await page.keyboard.press('Escape');
    await page.locator('[data-go-run]').click();
    await page.evaluate(() => { for (const part of document.querySelectorAll('.step, .lesson-try')) { part.hidden = false; if ('open' in part) part.open = true; } });
    await page.evaluate(() => document.querySelector('#term-example')?.closest('.step-body')?.removeAttribute('hidden'));
    const input = page.locator('#term-example .term-input');
    const man = async line => {
      await page.evaluate(line => { const box = document.querySelector('#term-example .term-input'); box.value = line; box.form.requestSubmit(); }, line);
    };
    ok(await input.count() === 1, 'the lesson has its terminal');
    for (const [line, name] of [['man curl', 'curl.1'], ['man 5 keepalived.conf', 'keepalived.conf.5'], ['man haproxy', 'haproxy.1']]) {
      await man(line);
      await page.waitForFunction(name => document.querySelector('#manuals-dialog [data-manual-body] article')?.dataset.page === name, name, {timeout: 15000});
      ok(true, `${line} opens ${name}`);
      await fits(line);
      if (name === 'curl.1') await shot('3-man');
      await page.keyboard.press('Escape');
    }
    await man('man haproxi');
    await page.waitForFunction(() => /No manual page for haproxi/.test(document.querySelector('#term-example').textContent), null, {timeout: 5000});
    const said = await page.locator('#term-example').textContent();
    ok(/haproxy\(1\) is open in Manuals/.test(said) && /The settings are in/.test(said), 'the terminal says where the page is');
    ok(/similar name: haproxy\(1\)/.test(said), 'a wrong name gets the names near it');
    await page.goto(base + 'manuals/');
    await page.locator('.manual-pages').first().waitFor();
    await fits('the list of all pages');
    await shot('4-list');
    await page.locator('.manual-input').first().fill('leastconn');
    await page.keyboard.press('Enter');
    await page.locator('[data-manual-results] a[data-manual-page="haproxy-4.2-acl"]').first().waitFor();
    ok(true, 'the search finds leastconn');
    await page.goto(base + 'manuals/?page=haproxy-4.2-acl#balance');
    await at('haproxy-4.2-acl', 'balance');
    ok(true, 'an address leads to one keyword');
    await shot('5-balance');
    await page.goto(base + 'manuals/?page=nginx-http-proxy#proxy_next_upstream');
    await at('nginx-http-proxy', 'proxy_next_upstream');
    await fits('a page of nginx');
    await shot('6-nginx');
  } catch (error) { ok(false, error.message.split('\n')[0]); await shot('failed').catch(() => {}); }
  await context.close();
}

async function every() {
  const {context, page, ok} = await open('every page', true, 'light');
  await page.goto(base + 'manuals/');
  let good = 0;
  for (const id of pages) {
    await page.goto(base + 'manuals/?page=' + id);
    const wide = await page.waitForFunction(id => document.querySelector('[data-manual-body] article')?.dataset.page === id && document.querySelector('#licence-notice'), id, {timeout: 10000})
      .then(() => page.evaluate(() => document.documentElement.scrollWidth > innerWidth), () => null);
    if (wide === false) good++; else ok(false, `${id} ${wide === null ? 'is not shown' : 'is wider than the screen'}`);
  }
  ok(good === pages.length, `${good} of ${pages.length} pages are shown whole, with their licence, and fit a phone`);
  await context.close();
}

await Promise.all([every(), learner(true, 'light').then(() => learner(true, 'dark')), learner(false, 'dark').then(() => learner(false, 'light'))]);
await browser.close();
server.close();
console.log(failed ? `${failed} failed` : 'the manuals passed');
process.exit(failed ? 1 : 0);
