// 10.2 How much can it take? A page takes 0.5 s in the example, so three servers with one page at a time give at most six
// pages a second on any device. ab waits for its first answer before it sends more, so 36 pages take 13
// rounds, not 12. In the part to fix a server makes four pages at once, half a second each, and answers 503 to a fifth request.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { slow, read, asked, used, noBalancer } from './shared.mjs';

const servers = ['web1', 'web2', 'web3'], CAN = 4;
const file = shop(Object.fromEntries(servers.map(name => [name, 'maxconn 1 check'])), {defaults: ['timeout queue 20s']});
const scene = page => ({files: {'lb:/etc/haproxy/haproxy.cfg': file, ...Object.fromEntries(servers.map(name => [`${name}:/etc/nginx/nginx.conf`, slow(page)]))},
  setup: servers.map(name => [name, 'nginx -s reload']), visitors: false});
const command = "for c in 3 12; do ab -n 36 -c $c http://shop.example/ | grep -E 'Level|\\(mean\\)'; done";
const measure = c => `ab -n 24 -c ${c} http://10.0.2.11/ | grep -E 'Non-2xx|\\(mean\\)'`;

mountLesson({
  right: 'B',
  example: {
    scene: scene({seconds: 0.5, limit: 1}),
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: [6, 2].map(c => `ab -n 36 -c ${c} http://shop.example/ | grep -E 'Level|\\(mean\\)'`),
    run: {
      on: 'visitor', command, shows: /12\n[^]*Requests per second[^]*Time per request/,
      after({text}) {
        const [few, many] = [...text.matchAll(/^Requests per second:\s+([\d.]+)/gm)].map(match => +match[1]), [short, long] = [...text.matchAll(/^Time per request:\s+([\d.]+)/gm)].map(match => match[1] / 1000);
        return {text: `In your run the shop gave ${few} pages a second to 3 visitors at a time, and ${many} to 12. The average wait went from ${short.toFixed(1)} to ${long.toFixed(1)} seconds.`,
          odd: Math.abs(few - many) < 1.2 && long > 3 * short ? '' : 'This run was unusual: your device may have been busy. Choose Run to see it again.'};
      },
    },
  },
  fix: {
    scene: scene({seconds: 0.5, limit: CAN}),
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: [2, 3, 6].map(measure),
    file: {},
    async check({on, wrong}) {
      const now = used(await asked(on));
      if (!Object.keys(now).length) return noBalancer;
      if (![11, 12, 13].every(n => now[n])) return '<p>All three servers belong in the list. Choose <strong>Undo all changes</strong>, and change only the numbers.</p>';
      const limits = Object.values(now).map(server => server.limit);
      if (limits.some(n => !n)) return '<p>A server has no limit now, so the balancer sends it every request at once. Some of them would get an error.</p>';
      if (limits.some(n => n > CAN)) return `<p>The balancer now sends a server up to ${Math.max(...limits)} requests at once, and that is too many. Measure web1 with that number after <code>-c</code>, and look for the line Non-2xx responses.</p>`;
      if (limits.every(n => n === 1)) return wrong ? '<p>The limit is the number after <code>maxconn</code>. It is still 1 for each server.</p>' : '<p>Each server still gets only one request at a time. How many can web1 take at once without an error?</p>';
      if (new Set(limits).size > 1) return '<p>The three servers are alike, but their limits are not. Give all three the same number.</p>';
      if (limits[0] < CAN) return `<p>There are no errors with ${limits[0]} at once, but a server can take more. Measure web1 with a higher number after <code>-c</code>.</p>`;
      const seen = read((await on('visitor', 'ab -n 36 -c 12 http://shop.example/')).text);
      return seen.done === 36 && !seen.errors ? null : '<p>The limits are right, but some visitors got an error. Choose <strong>Check</strong> once more.</p>';
    },
    answer: `<p>With 4 at once web1 gives about 8 pages a second and no errors. With 5 at once there are errors. So the limit is 4, for all three servers:</p><pre class="code-block">  server web1 10.0.2.11:80 maxconn 4 check
  server web2 10.0.2.12:80 maxconn 4 check
  server web3 10.0.2.13:80 maxconn 4 check</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>`,
    passed: 'Each server now gets up to four requests at once, which is all that it can take. Twelve visitors at a time are served without a queue, and without an error.',
  },
});
