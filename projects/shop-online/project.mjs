// The project of Part 1: a shop goes online. The shop goes on from step to step: the servers come in (chapters 1 and 2), the log
// and the statistics find two faults (2.3, 2.4), the photos get a backend of their own (4.3), and each backend gets its own way of
// choosing (5.2, 5.4). web3's web server listens at port 8080 in every step: the learner finds that in step 1. notes.md has the
// design and what was measured.
import { mountProject } from '../../project.mjs';
import { shop, web } from '../../configs.mjs';

const FILE = 'lb:/etc/haproxy/haproxy.cfg', HOST = {'10.0.2.11': 'web1', '10.0.2.12': 'web2', '10.0.2.13': 'web3'};

// The web servers. Pages say "hello from web1", photos say "/photos/red.jpg from web3".
const photoPart = '    location /photos/ { return 200 "$uri from $hostname\\n"; }\n';
const at8080 = text => text.replace('listen 80;', 'listen 8080;');
const nginx = {
  pages: at8080(web()),
  broken: web({status: 500, page: 'Something went wrong.\\n'}),
  noPhotos: web({extra: '    location /photos/ { return 404 "There is no such photo here.\\n"; }\n'}),
  photos: at8080(web({status: 404, page: 'There is no such page here.\\n', extra: photoPart})),
  both: web({extra: photoPart}),
};
const conf = (host, text) => [`${host}:/etc/nginx/nginx.conf`, text];
// A web server that runs gets its new file; one that is stopped starts with it.
const load = host => [host, 'nginx -s reload 2>/dev/null || nginx'];
const startLog = ['lb', 'syslogd -S -O /var/log/haproxy.log'];
const slow = ['web1', 'tc qdisc replace dev eth0 root netem delay 800ms'];
const crowd = ['visitor', 'trap "" PIPE; for i in 1 2 3 4 5; do setsid visitors 80 0.3 / </dev/null >/dev/null 2>&1 & done'];
const asks = checks => ['lb', checks.map(([url, word]) => `curl -s -m 2 ${url} | grep -q '${word}'`).join(' && ')];

// The balancer's file at the start of each step: what a learner has written at the end of the step before.
const LOG = {global: ['log /dev/log local0'], defaults: ['log global', 'option httplog']};
const STATS = '\nfrontend stats\n  bind 10.0.2.1:8404\n  stats uri /stats\n';
const port8080 = text => text.replace('10.0.2.13:80 ', '10.0.2.13:8080 ');
const files = [
  shop().replace(/  server web[23] .*\n/g, ''),
  port8080(shop()),
  port8080(shop({}, LOG)).replace(/  server web2 .*\n/, '') + STATS,
  shop({}, {...LOG, frontend: ['acl photos path_beg /photos', 'use_backend photos if photos']}).replace(/  server web3 .*\n/, '') + '\nbackend photos\n  server web3 10.0.2.13:8080 check\n' + STATS,
];

// What the changes of each step need before visitors come.
const ready = [
  asks([['10.0.2.13:8080/', 'web3']]),
  asks([['10.0.2.12/', 'wrong']]),
  asks([['10.0.2.13:8080/photos/a', 'web3'], ['10.0.2.12/', 'web2'], ['10.0.2.11/photos/a', 'no such']]),
  asks([['10.0.2.12/photos/a', 'web2']]),
];
const begins = [
  null,
  {files: Object.fromEntries([conf('web2', nginx.broken)]), setup: [load('web2'), ['web3', 'nginx -s stop'], startLog], ready: ready[1]},
  {files: Object.fromEntries([conf('web1', nginx.noPhotos), conf('web2', nginx.noPhotos), conf('web3', nginx.photos)]), setup: [load('web1'), load('web2'), load('web3')], ready: ready[2]},
  {files: Object.fromEntries([conf('web2', nginx.both)]), setup: [load('web2'), slow], after: [crowd], ready: ready[3]},
];
// Each step's shop from nothing: its file, and what the steps before it changed on the servers.
const scenes = [
  {files: Object.fromEntries([[FILE, files[0]], conf('web3', nginx.pages)]), setup: [load('web3'), ['web2', 'nginx -s stop']], ready: ready[0]},
  {files: Object.fromEntries([[FILE, files[1]], conf('web3', nginx.pages), conf('web2', nginx.broken)]), setup: [load('web2'), ['web3', 'nginx -s stop'], startLog], ready: ready[1]},
  {files: Object.fromEntries([[FILE, files[2]], conf('web1', nginx.noPhotos), conf('web2', nginx.noPhotos), conf('web3', nginx.photos)]), setup: [load('web1'), load('web2'), load('web3'), startLog], ready: ready[2]},
  {files: Object.fromEntries([[FILE, files[3]], conf('web1', nginx.noPhotos), conf('web2', nginx.both), conf('web3', nginx.photos)]), setup: [load('web1'), load('web2'), load('web3'), startLog, slow],
    after: [crowd], ready: ready[3]},
];

// What HAProxy says of each server: its backend, its name, the web host at its address, its state, its weight, how often it
// could not connect, and how often it was chosen. The names are the learner's, so the host comes from the address.
async function servers(on) {
  for (let i = 0; i < 4; i++) {
    const lines = (await on('lb', '[ ! -S /run/haproxy.sock ] || echo "show stat" | socat -t 10 stdio /run/haproxy.sock')).text.trim().split('\n');
    const head = lines.find(line => line.startsWith('# '));
    if (!head) { if (!lines.join('').trim()) return []; continue; }
    const names = head.slice(2).split(',');
    return lines.filter(line => !line.startsWith('#')).map(line => Object.fromEntries(line.split(',').map((value, n) => [names[n], value])))
      .filter(row => row.svname && !/^(FRONTEND|BACKEND)$/.test(row.svname))
      .map(row => ({backend: row.pxname, name: row.svname, host: HOST[(row.addr ?? '').split(':')[0]] ?? row.svname, status: row.status, weight: row.weight, econ: +row.econ || 0, chosen: +row.lbtot || 0}));
  }
  return [];
}
// The same, once no server is on its way up or down, or after six seconds.
async function settled({on, pause}) {
  // A server that was just started is DOWN until its check has passed twice, two seconds apart.
  let now = await servers(on);
  for (const end = Date.now() + 6000; Date.now() < end && now.some(row => /DOWN|\d\/\d/.test(row.status));) { await pause(300); now = await servers(on); }
  return now;
}
// One curl, so one connection, for several paths: the balancer chooses a server for each request. code and server for each.
async function ask(on, paths) {
  const {text} = await on('visitor', `curl -s -m 9 -w '=%{http_code}\\n' ${paths.map(path => 'http://shop.example' + path).join(' ')}`);
  const answers = [];
  let body = '';
  for (const line of text.split('\n')) {
    const end = /^(.*)=(\d{3})$/.exec(line);
    if (!end) { body += line + '\n'; continue; }
    body += end[1];
    const word = body.trim().split(/\s+/).pop();
    answers.push({path: paths[answers.length], code: end[2], server: end[2] === '200' && /^web\d$/.test(word) ? word : null});
    body = '';
  }
  return answers;
}
const listening = async on => /:80\s/.test((await on('lb', 'ss -ltn')).text);
const NOT_RUNNING = '<p>Nothing listens at port 80 of lb, so the visitors are refused. Choose <strong>Test the file</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
const and = names => names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names[0];
const are = (names, one, more) => names.length > 1 ? more : one;

// What to say about visitors who got an error. before: the servers before the visits, to tell which ones the balancer could not reach.
function errors(bad, all, before, after, wrong) {
  const codes = [...new Set(bad.map(one => one.code))], count = `${bad.length} of ${all.length} requests`;
  if (codes.length === 1 && codes[0] === '000') return `<p>${count} got no answer at all. Is the balancer running? Choose <strong>Test the file</strong>.</p>`;
  if (codes.length === 1 && codes[0] === '503') {
    const failed = after.filter(row => row.econ > (before.find(old => old.backend === row.backend && old.name === row.name)?.econ ?? 0)).map(row => row.host);
    if (!failed.length) return `<p>${count} got error 503 from the balancer: it had no server that works for them.</p>`;
    return wrong ? `<p>${count} got error 503 from the balancer, after a wait. It could not connect to ${and(failed)}. Ask ${are(failed, 'it', 'each of them')} yourself from lb, with curl and the address, and read the error.</p>`
      : `<p>${count} got error 503 from the balancer, after a wait. That means that it could not connect to a server. Which one?</p>`;
  }
  if (codes.length === 1 && codes[0] === '500') return wrong ? `<p>${count} got error 500. A server sent it. In the log, look for a line with the status <code>500</code>. The server is named in the same line, after the backend's name and a slash.</p>`
    : `<p>${count} got error 500. A server sent it, not the balancer. Which server is it?</p>`;
  return `<p>${count} got an error: ${and(codes)}.</p>`;
}

mountProject({
  file: {},
  steps: [
    {
      scene: scenes[0],
      hosts: ['visitor', 'lb', 'web2', 'web3'],
      chips: ['curl -s http://shop.example/', 'ss -ltn'],
      async check({on, pause, wrong}) {
        if (!await listening(on)) return NOT_RUNNING;
        const before = await settled({on, pause}), got = await ask(on, Array(9).fill('/')), after = await servers(on);
        const bad = got.filter(one => one.code !== '200');
        if (bad.length) return errors(bad, got, before, after, wrong);
        const sent = new Set(got.map(one => one.server)), idle = ['web1', 'web2', 'web3'].filter(name => !sent.has(name));
        if (!idle.length) return null;
        const missing = idle.filter(name => !after.some(row => row.host === name)), down = idle.filter(name => after.some(row => row.host === name && /DOWN/.test(row.status)));
        if (missing.length) return `<p>${and(idle)} sent no pages. ${and(missing)} ${are(missing, 'is', 'are')} not on the balancer's list: the backend has no line for ${are(missing, 'it', 'them')}.</p>`;
        if (down.length) return wrong ? `<p>${and(down)} ${are(down, 'is', 'are')} on the balancer's list, but the balancer says <code>DOWN</code>: its check gets no answer there. Ask ${are(down, 'it', 'each of them')} yourself from lb, with curl and the address, and read the error.</p>`
          : `<p>${and(down)} sent no pages. The balancer knows ${are(down, 'it', 'them')}, but does not use ${are(down, 'it', 'them')}. Why not?</p>`;
        return `<p>${and(idle)} sent no pages in this check. Choose <strong>Check</strong> once more.</p>`;
      },
      answer: '<p>The web server of web2 was stopped, and the one of web3 listens at port 8080, not 80. On web2, start it:</p><pre class="code-block">nginx</pre><p>The backend needs a line for each server, with the port where it listens:</p><pre class="code-block">  server web1 10.0.2.11:80 check\n  server web2 10.0.2.12:80 check\n  server web3 10.0.2.13:8080 check</pre><p>Choose <strong>Reload</strong>, and then <strong>Check</strong>.</p>',
      passed: 'All three servers send pages. web2 had to be started, and web3 listens at port 8080. The visitors never needed to know.',
    },
    {
      scene: scenes[1], begin: begins[1],
      hosts: ['lb', 'visitor', 'web3'],
      chips: ['tail -n 6 /var/log/haproxy.log', "curl -s 'http://10.0.2.1:8404/stats;csv' | cut -d, -f1,2,8,18"],
      async check({on, pause, wrong}) {
        if (!await listening(on)) return NOT_RUNNING;
        const lines = parseInt((await on('lb', 'wc -l < /var/log/haproxy.log')).text, 10) || 0;
        const before = await settled({on, pause}), got = await ask(on, Array(6).fill('/')), after = await servers(on);
        await pause(500);
        const fresh = (await on('lb', `tail -n +${lines + 1} /var/log/haproxy.log`)).text;
        if (!/haproxy/.test(fresh)) return wrong ? '<p>No new line came into <code>/var/log/haproxy.log</code> during the check. The balancer has to send its log to <code>/dev/log</code>, and every frontend has to use it. <a href="../../lessons/2-3/">Lesson 2.3</a> shows the three lines.</p>'
          : '<p>The check made some visits, but no new line came into the log, <code>/var/log/haproxy.log</code> on lb.</p>';
        if (!/\S+\/\S+ -?\d+\/-?\d+\/-?\d+\/-?\d+\/-?\d+ \d{3} /.test(fresh)) return '<p>The log has new lines, but they do not name the server and the status of each visit. One more line makes the log write all of that for a web request.</p>';
        if (!/^# pxname/.test((await on('lb', "curl -s -m 5 'http://10.0.2.1:8404/stats;csv' | head -n 1")).text)) return '<p>The log works. The page of statistics does not answer yet at <code>http://10.0.2.1:8404/stats</code>.</p>';
        const bad = got.filter(one => one.code !== '200');
        if (bad.length) return errors(bad, got, before, after, wrong);
        const sent = new Set(got.map(one => one.server)), idle = ['web1', 'web3'].filter(name => !sent.has(name));
        if (!idle.length) return null;
        const down = idle.filter(name => after.some(row => row.host === name && /DOWN/.test(row.status)));
        if (down.length) return wrong ? `<p>No visitor gets an error, but ${and(idle)} sent no pages. The statistics say <code>DOWN</code> for ${and(down)}: the check gets no answer there. Ask ${are(down, 'it', 'each')} yourself from lb, and read the error.</p>`
          : `<p>No visitor gets an error, but ${and(idle)} sent no pages. What do the statistics say about ${are(idle, 'it', 'them')}?</p>`;
        return `<p>No visitor gets an error, but ${and(idle)} sent no pages. Only the broken server should be left out.</p>`;
      },
      answer: '<p>The log shows the status 500 in every line with web2, so web2 has to leave the backend: remove its line. The statistics show web3 as <code>DOWN</code>, and lb gets "Connection refused" there: its web server is stopped. These lines turn on the log and the statistics:</p><pre class="code-block">global\n  log /dev/log local0\n\ndefaults\n  log global\n  option httplog\n\nfrontend stats\n  bind 10.0.2.1:8404\n  stats uri /stats</pre><p>Choose <strong>Reload</strong>. Then start the web server on web3:</p><pre class="code-block">nginx</pre><p>Wait a few seconds, and choose <strong>Check</strong>.</p>',
      passed: 'The log named web2, which answered with error 500, and the statistics showed that web3 was down. web2 is out until it is mended, and web3 runs again.',
    },
    {
      scene: scenes[2], begin: begins[2],
      hosts: ['visitor', 'lb', 'web3'],
      chips: ['curl -s shop.example/hats shop.example/photos/red.jpg', 'tail -n 6 /var/log/haproxy.log'],
      async check({on, pause, wrong}) {
        if (!await listening(on)) return NOT_RUNNING;
        const paths = ['/', '/hats', '/photos/red.jpg', '/shoes', '/photos/blue.jpg', '/', '/bags', '/photos/red.jpg'];
        const before = await settled({on, pause});
        let got = await ask(on, paths);
        const pages = () => got.filter(one => !one.path.startsWith('/photos/')), photos = () => got.filter(one => one.path.startsWith('/photos/'));
        if (pages().every(one => one.code === '200') && !pages().some(one => one.server === 'web2')) got = await ask(on, paths);
        const after = await servers(on);
        if (!got.length) return NOT_RUNNING;
        const lost = pages().filter(one => one.code === '404');
        if (lost.length) return wrong ? `<p>${lost.length} of ${pages().length} pages got error 404. web3 has only photos now, so it says that it has no such page. Which backend should web3 not be in any more?</p>`
          : `<p>${lost.length} of ${pages().length} pages got error 404, "There is no such page here". Which server sent that?</p>`;
        const badPages = pages().filter(one => one.code !== '200');
        if (badPages.length) return errors(badPages, pages(), before, after, wrong);
        const noPhoto = photos().filter(one => one.code === '404');
        if (noPhoto.length) return wrong ? '<p>The photos still go to the servers of the pages, which have none. A rule in the frontend can send each path that begins with <code>/photos</code> to a backend of its own.</p>'
          : `<p>The pages come, but ${noPhoto.length} of ${photos().length} photos got error 404, "There is no such photo here". Where do the photos go now?</p>`;
        const badPhotos = photos().filter(one => one.code !== '200');
        if (badPhotos.length) {
          const down = after.filter(row => row.host === 'web3' && /DOWN/.test(row.status));
          if (down.length) return `<p>The photos got error 503. The balancer says <code>DOWN</code> for web3 in the backend <code>${down[0].backend}</code>: its check gets no answer at that address and port.</p>`;
          return errors(badPhotos, photos(), before, after, wrong);
        }
        const elsewhere = photos().filter(one => one.server !== 'web3');
        if (elsewhere.length) return `<p>Some photos came from ${and([...new Set(elsewhere.map(one => one.server))])}. All of them should come from web3.</p>`;
        const sent = new Set(pages().map(one => one.server)), idle = ['web1', 'web2'].filter(name => !sent.has(name));
        if (idle.includes('web2') && !after.some(row => row.host === 'web2')) return '<p>Photos and pages come, but web2 sends no pages. It is mended: bring it back.</p>';
        if (idle.length) return `<p>Photos and pages come, but ${and(idle)} sent no pages. Both web1 and web2 should share them.</p>`;
        return null;
      },
      answer: '<p>web3 leaves the backend <code>servers</code>, and web2 comes back. A rule sends the photos to a new backend, with web3 at the port where it listens:</p><pre class="code-block">frontend shop\n  bind :80\n  acl photos path_beg /photos\n  use_backend photos if photos\n  default_backend servers\n\nbackend servers\n  balance roundrobin\n  server web1 10.0.2.11:80 check\n  server web2 10.0.2.12:80 check\n\nbackend photos\n  server web3 10.0.2.13:8080 check</pre><p>Choose <strong>Reload</strong>, and then <strong>Check</strong>.</p>',
      passed: 'A rule sends each path that begins with /photos to web3. All other pages come from web1 and web2.',
    },
    {
      scene: scenes[3], begin: begins[3],
      hosts: ['lb', 'visitor'],
      chips: ['tail -n 6 /var/log/haproxy.log', "curl -s 'http://shop.example/photos/[1-6].jpg'", "curl -s --no-progress-meter -Z --parallel-max 6 'http://shop.example/?[1-120]' | sort | uniq -c"],
      async check({on, pause, wrong}) {
        if (!await listening(on)) return NOT_RUNNING;
        const now = await settled({on, pause});
        // The photos: each one from one server, and both servers in use.
        const photos = await ask(on, ['a', 'b', 'c', 'd'].flatMap(name => Array(3).fill(`/photos/${name}.jpg`)).concat(Array.from({length: 12}, (_, n) => `/photos/${n + 1}.jpg`)));
        const bad = photos.filter(one => one.code !== '200');
        if (bad.length) return `<p>${bad.length} of ${photos.length} photos got an error: ${and([...new Set(bad.map(one => one.code))])}. Ask for a photo yourself on visitor, and read what comes back.</p>`;
        const from = new Set(photos.map(one => one.server));
        const photoBackend = now.find(row => row.host === 'web3')?.backend, web2Down = now.find(row => row.backend === photoBackend && row.host === 'web2' && /DOWN/.test(row.status));
        if (!from.has('web2') && web2Down) return `<p>The photos come, but all of them from web3. web2 is in the backend <code>${photoBackend}</code>, but the balancer says <code>DOWN</code> for it there: its check gets no answer at that address and port.</p>`;
        if (!from.has('web2')) return '<p>The photos come, but all of them from web3. web2 has a copy of the photos now: put it in the backend of the photos too.</p>';
        const split = ['a', 'b', 'c', 'd'].filter(name => new Set(photos.filter(one => one.path === `/photos/${name}.jpg`).map(one => one.server)).size > 1);
        if (split.length) return wrong ? '<p>The same photo still comes from both servers. What can choose the server, so that it is the same each time? <a href="../../lessons/5-4/">Lesson 5.4</a> shows it.</p>'
          : `<p>Both servers send photos, but the same photo came from both of them: /photos/${split[0]}.jpg, asked three times. Then each server has to keep every photo in its memory.</p>`;
        if (from.size < 2) return '<p>Each photo comes from one server, but all of them from the same one. Both web2 and web3 should send photos.</p>';
        // The pages: web1 is slow. It stays in, with the same weight as web2, and gets clearly fewer pages than web2.
        const pages = now.filter(row => row.backend === now.find(one => one.host === 'web1')?.backend);
        if (!pages.length || pages.find(row => row.host === 'web1').status === 'MAINT') return '<p>web1 is not in the shop any more. It is slow, but it still works, and tomorrow another server may be slow: put it back, and let the balancer choose.</p>';
        if (new Set(pages.map(row => row.weight)).size > 1) return '<p>The servers of the pages have different weights now. That is a fixed share, and it is wrong as soon as another server is slow. Give them the same weight, and change how the balancer chooses.</p>';
        // While 120 pages are asked six at a time, how often the balancer chose web1, of all the pages that it sent to these servers (the
        // row of visitors and five more come too). Round robin gives exactly a half at any speed; fewest connections and random(2) gave
        // web1 at most 21 % on a busy computer (notes.md).
        const chosen = async () => Object.fromEntries((await servers(on)).filter(row => row.backend === pages[0].backend).map(row => [row.name, row.chosen]));
        const start = await chosen(), {text} = await on('visitor', "curl -s --no-progress-meter -Z --parallel-max 6 'http://shop.example/?[1-120]' | sort | uniq -c"), to = await chosen();
        const count = name => +(new RegExp(`(\\d+) hello from ${name}`).exec(text)?.[1] ?? 0), all = count('web1') + count('web2') + count('web3');
        if (all < 120) return `<p>Only ${all} of 120 pages came. Ask for a page yourself on visitor, and read what comes back.</p>`;
        const slowName = pages.find(row => row.host === 'web1').name, grew = name => (to[name] ?? 0) - (start[name] ?? 0);
        const web1 = grew(slowName), sum = Object.keys(to).reduce((total, name) => total + grew(name), 0);
        if (!web1 || web1 < 0.03 * sum) return '<p>The balancer sent no pages to web1. It still works: it should get fewer pages, not none. What chooses the server now?</p>';
        if (web1 === sum) return '<p>The balancer sent every page to web1, and none to the other server. What chooses the server now?</p>';
        if (web1 > 0.4 * sum) return `<p>While the check asked for 120 pages, six at a time, the balancer sent ${web1} of ${sum} pages to the slow web1. ` + (wrong ? 'Look at the line that begins with <code>balance</code> in the backend of the pages. Which way of choosing looks at how busy each server is?</p>' : 'It does not look at how busy a server is.</p>');
        return null;
      },
      answer: '<p>The log shows that web1 needs about 0.8 s to connect and 0.8 s more to answer, so a visit there takes about 1.6 s. In the backend of the pages, the balancer should look at how busy each server is:</p><pre class="code-block">  balance leastconn</pre><p>In the backend of the photos, the address of the photo chooses the server, and web2 comes in:</p><pre class="code-block">backend photos\n  balance uri\n  hash-type consistent\n  server web2 10.0.2.12:80 check\n  server web3 10.0.2.13:8080 check</pre><p>Choose <strong>Reload</strong>, and then <strong>Check</strong>.</p>',
      passed: 'The slow web1 gets few pages, and it would be the same for any other slow server. Each photo comes from one server, so web2 and web3 each keep about half of them in memory. With two servers the usual hash would do too; the answer has <code>hash-type consistent</code>, so that when the shop gets a third server for photos, only the photos of a server that stops move.',
    },
  ],
});
