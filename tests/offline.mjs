// The course without a connection, in headless Chromium, with the real worker (sw.js), the real machine and a server that
// ends every connection. A learner who saved nothing still opens a lesson read before, and is told when a page is not here.
// Then a learner saves the course in Settings, every connection ends, every page of the course opens from the copy, a lesson's
// servers start from it and a command runs, the manuals open, and Settings says that the course is saved.
//   node tests/offline.mjs      Pictures go to shots/. Needs `python3 -B build.py` first.
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('..', import.meta.url).pathname, site = root + '.work/web/';
const types = {html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm', svg: 'image/svg+xml'};
let online = true;
const server = http.createServer((request, response) => {
  if (!online) return request.socket.destroy();
  let file = site + decodeURIComponent(new URL(request.url, 'http://x').pathname);
  if (file.endsWith('/')) file += 'index.html';
  if (file.includes('..') || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { response.writeHead(404); return response.end(); }
  response.writeHead(200, {'Content-Type': types[file.split('.').pop()] ?? 'application/octet-stream'});
  fs.createReadStream(file).pipe(response);
}).listen(0);
server.on('connection', socket => { if (!online) socket.destroy(); });
const cut = () => { online = false; server.closeAllConnections(); };
const base = `http://localhost:${server.address().port}/load-balancing-lab/`;
fs.mkdirSync(root + 'shots', {recursive: true});
const browser = await chromium.launch(process.env.CHROMIUM ? {executablePath: process.env.CHROMIUM, args: ['--no-sandbox']} : {});
let failed = 0;
const ok = (good, text) => { console.log(good ? 'ok   ' : 'FAIL ', text); if (!good) failed++; };
const errors = [];
async function open() {
  const context = await browser.newContext({viewport: {width: 390, height: 780}, isMobile: true, hasTouch: true});
  context.on('page', page => page.on('pageerror', error => errors.push(String(error))));
  return context;
}
const ready = page => page.waitForFunction(() => window.courseCopyReady, null, {timeout: 60000});
const status = '#load-balancing-lab-offline-status';
const says = (page, pattern, timeout = 60000) => page.waitForFunction(([s, p]) => new RegExp(p).test(document.querySelector(s)?.textContent ?? ''), [status, pattern.source], {timeout});
const running = page => page.waitForFunction(() => /are running/.test(document.querySelector('[data-machine-text]')?.textContent), null, {timeout: 180000});

try {
  // Saved nothing: a lesson read before opens again, and another one says that it is not on this device.
  const reader = await open(), read = await reader.newPage();
  await read.goto(base + 'lessons/2-1/');
  await ready(read);
  await running(read);
  cut();
  await read.goto(base + 'lessons/2-1/');
  ok(await read.locator('article[data-lesson]').count() === 1, 'without a saved copy, a lesson read before opens again');
  await read.goto(base + 'lessons/2-2/');
  ok(await read.textContent('h1') === 'This page is not on this device', 'and a lesson not read says that it is not on this device');
  online = true;
  await reader.close();

  // Save the course in Settings.
  const context = await open(), page = await context.newPage();
  await page.goto(base + 'lessons/6-1/');
  await ready(page);
  await page.locator('#app-status-open:enabled').click();
  await says(page, /^This course is not saved on this device\./);
  const size = await page.textContent('#load-balancing-lab-offline-size');
  ok(/About \d+ MB to download\./.test(size), 'Settings gives the size: ' + size);
  await page.screenshot({path: root + 'shots/offline-1-settings.png'});
  const began = Date.now();
  await page.locator('#course-offline [data-part=save]').click();
  await says(page, /^Every lesson and its servers are saved on this device, and every file was checked\.$/, 600000);
  ok(true, `the course is saved, in ${((Date.now() - began) / 1000).toFixed(0)} s`);
  ok(await page.getAttribute('#app-status-open', 'data-offline-state') === 'saved', 'the header says that the course is saved');
  await page.screenshot({path: root + 'shots/offline-2-saved.png'});
  await page.close();

  // No connection: every page of the course, each as a new load.
  cut();
  const other = await context.newPage();
  await other.goto(base);
  const pages = await other.evaluate(async () => {
    const name = (await caches.keys()).find(one => one.includes(':lessons-'));
    return (await (await caches.open(name)).keys()).map(request => request.url).filter(url => url.endsWith('/index.html'));
  });
  let opened = 0;
  for (const url of pages) {
    const answer = await other.goto(url.replace(/index\.html$/, ''));
    const good = answer.status() === 200 && await other.locator('main h1').first().waitFor({state: 'attached', timeout: 10000}).then(() => true, () => false);
    if (good) opened++; else ok(false, url + ' does not open');
  }
  ok(pages.length > 80 && opened === pages.length, `${opened} of ${pages.length} pages open without a connection`);

  // A lesson's servers start from the copy, and its command runs.
  await other.goto(base + 'lessons/2-1/');
  await other.locator('[data-go-run]').click();
  await other.waitForSelector('[data-after-run]:not([hidden])', {timeout: 240000});
  const output = await other.locator('[data-output]').innerText();
  ok(/hello from web1\s+hello from web2/.test(output), 'lesson 2.1 runs its command without a connection');
  await other.screenshot({path: root + 'shots/offline-3-run.png'});
  // man in a terminal opens the manual set from the copy.
  await other.evaluate(() => { for (const part of document.querySelectorAll('.step, .lesson-try')) { part.hidden = false; if ('open' in part) part.open = true; } });
  await other.evaluate(() => { const box = document.querySelector('#term-example .term-input'); box.value = 'man curl'; box.form.requestSubmit(); });
  ok(await other.waitForFunction(() => document.querySelector('#manuals-dialog [data-manual-body] article')?.dataset.page === 'curl.1', null, {timeout: 15000}).then(() => true, () => false),
    'man curl opens the manual without a connection');
  await other.keyboard.press('Escape');
  await other.goto(base + 'manuals/?page=haproxy-4.2-acl');
  ok(await other.waitForFunction(() => document.querySelector('[data-manual-body] article')?.dataset.page === 'haproxy-4.2-acl' && document.querySelector('#licence-notice'), null, {timeout: 15000})
    .then(() => true, () => false), 'the manuals page shows a page with its licence without a connection');
  await other.click('#app-status-open');
  await says(other, /^Every lesson and its servers are saved on this device\. You can use this course without a connection\.$/);
  ok(true, 'Settings says that the course is saved');
  await other.screenshot({path: root + 'shots/offline-4-settings.png'});
  await context.close();
} catch (error) { ok(false, error.message.split('\n')[0]); }
ok(!errors.length, 'no page error' + (errors.length ? ': ' + errors.join('; ').slice(0, 500) : ''));
await browser.close();
server.close();
console.log(failed ? `${failed} failed` : 'the course works without a connection');
process.exit(failed ? 1 : 0);
