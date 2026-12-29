// 10.3 How many spare servers? The visitors come at a set pace (shared-crowd.mjs). Example: one every 1.25 s, 3 s for a page, one page at a
// time. Three servers make 30 pages in 30 s and 24 visitors come; two make 20, so each visitor waits 0.25 s longer than the last.
// Fix: one every 1.875 s, 16 in 30 s. Two servers are enough, but only while both work.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { slow, asked, used, noBalancer } from './shared.mjs';
import { crowd } from './shared-crowd.mjs';

const servers = ['web1', 'web2', 'web3'], state = (name, word) => `echo "set server servers/${name} state ${word}" | socat stdio /run/haproxy.sock`;
const stat = 'echo "show stat" | socat stdio /run/haproxy.sock | cut -d, -f1,2,18';
const file = shop(Object.fromEntries(servers.map(name => [name, 'maxconn 1 check'])), {defaults: ['timeout queue 2s']});
// visitors: null starts none of the usual visitors, and keeps their row on the page.
const scene = (gap, config) => ({files: {'lb:/etc/haproxy/haproxy.cfg': config, 'visitor:/etc/lab/crowd': {text: crowd, mode: '755'},
  ...Object.fromEntries(servers.map(name => [`${name}:/etc/nginx/nginx.conf`, slow({seconds: 3, limit: 1})]))},
  setup: servers.map(name => [name, 'nginx -s reload']), after: [['visitor', `setsid /etc/lab/crowd ${gap} </dev/null >/dev/null 2>&1 &`]], visitors: null});
const failed = visitor => visitor.code !== '200';

mountLesson({
  right: 'C',
  example: {
    scene: scene(1250, file),
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: [state('web3', 'ready'), state('web3', 'maint'), stat],
    run: {
      on: 'lb', command: state('web3', 'maint'), note: 'web3 is taken out now.',
      // Not while visitors still queue from the start, when a slow device was busy: a page alone takes 3 s.
      before: list => list.length >= 6 && list.slice(-3).every(visitor => !failed(visitor) && visitor.ms < 3900),
      until: list => list.filter(failed).length >= 2 && !failed(list.at(-1)),
      limit: 60000,
      after({list}) {
        const first = list.findIndex(failed), good = list.slice(0, Math.max(first, 0));
        if (first < 0) return {odd: 'This run was unusual: nobody got an error. Choose Run to see it again.'};
        const longest = Math.max(...good.map(visitor => visitor.ms));
        return {text: `In your run ${first} visitors still got a page after web3 was taken out, and the wait went up to ${(longest / 1000).toFixed(1)} seconds. The next visitor got an error.`,
          odd: first < 5 ? 'This run was unusual: the errors came very soon, so your device may have been busy. Choose Run to see it again.' : ''};
      },
    },
  },
  fix: {
    scene: scene(1875, file.replace(/ {2}server web3.*\n/, '')),
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: [state('web1', 'maint'), state('web1', 'ready'), stat],
    file: {},
    async check({on, visitors, pause}) {
      let all = await asked(on);
      if (!Object.keys(all).length) return noBalancer;
      const out = Object.keys(all).filter(name => all[name].status.startsWith('MAINT'));
      for (const name of out) await on('lb', state(name, 'ready'));
      if (out.length) all = await asked(on);
      const now = used(all);
      for (const [n, name] of [[11, 'web1'], [12, 'web2']]) if (!now[n]) return `<p>The balancer does not use ${name} now. Two servers have to be left when one is out, so ${name} belongs in the list too.</p>`;
      if (Object.values(now).some(server => server.limit !== 1)) return '<p>One of the servers does not have the limit 1. Every server here makes one page at a time, and answers a second request with an error. Compare the ends of the lines.</p>';
      if (now[13]?.status === 'no check') return '<p>The balancer has web3 now, but would not notice when web3 fails. Compare its line with the other two.</p>';
      // Take web1 out, and watch: with one server left, a visitor gets an error within about five.
      const {name} = now[11], began = await visitors(1, 10000);
      if (!began.length) return '<p>No visitors come. Choose <strong>Reset</strong>, and try again.</p>';
      await on('lb', state(name, 'maint'));
      const list = await visitors(list => list.length >= 7 || list.some(failed), 40000);
      await on('lb', state(name, 'ready'));
      await pause(200);
      if (list.length >= 7 && !list.some(failed)) return null;
      if (Object.values(all).some(server => server.spare)) return '<p>The check took web1 out, and a visitor got an error. A server marked <code>backup</code> gets visitors only when <strong>all</strong> the others are out. Here one was still there, and too slow by itself.</p>';
      return now[13] ? '<p>The check took web1 out, and a visitor got an error. Your device may have been busy: choose <strong>Check</strong> once more.</p>'
        : '<p>The check took web1 out, and a visitor got an error. One server was left, and it makes 10 pages in 30 seconds. How many servers have to be left for 16 visitors?</p>';
    },
    answer: '<p>For 16 visitors in 30 seconds the shop needs two servers, because one makes only 10 pages. One more has to be there for when one is out. So the list needs three. Add this line at the end:</p><pre class="code-block">  server web3 10.0.2.13:80 maxconn 1 check</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The shop needs two servers and now has three. The check took web1 out, and web2 and web3 gave every visitor a page.',
  },
});
