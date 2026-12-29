// 11.2 Retries make it worse. Every server answers 503, as a server does that is full. The counts are HAProxy's own (stot).
import { mountLesson } from '../../lesson.mjs';
import { shop, web } from '../../configs.mjs';

const all = ['web1', 'web2', 'web3'];
const TEN = `#!/bin/bash
# Ten visitors ask for the page once each. Then: how many requests did HAProxy send to the servers for them?
count() { echo "show stat" | socat stdio /run/haproxy.sock | awk -F, '$2 ~ /^web/ {print $2, $8}'; }
count > /tmp/before
for i in 1 2 3 4 5 6 7 8 9 10; do curl -s -o /dev/null http://10.0.1.1/; done
echo "visitors: 10"
count | awk 'NR == FNR {had[$1] = $2; next} {n = $2 - had[$1]; sum += n; print "requests to " $1 ": " n} END {print "requests in all: " sum}' /tmp/before -
`;
const good = web(), full = web({status: 503, page: 'too busy\\n'});
const files = {'lb:/etc/lab/ten-visitors': {text: TEN, mode: '755'}, ...Object.fromEntries(all.flatMap(name => [[`${name}:/etc/nginx/nginx.conf`, full], [`${name}:/etc/lab/good.conf`, good], [`${name}:/etc/lab/full.conf`, full]]))};
const setup = all.map(name => [name, 'nginx -s reload']);
const file = lines => shop({}, {backend: lines});

mountLesson({
  right: 'C',
  example: {
    scene: {files: {...files, 'lb:/etc/haproxy/haproxy.cfg': file(['retries 3', 'retry-on 503'])}, setup, visitors: false},
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: ['/etc/lab/ten-visitors', 'curl -si http://shop.example/', 'cat /etc/lab/ten-visitors'],
    run: {on: 'lb', command: '/etc/lab/ten-visitors', shows: /requests in all: 40\b/},
  },
  fix: {
    scene: {files: {...files, 'lb:/etc/haproxy/haproxy.cfg': file(['retries 10', 'retry-on 503', 'option redispatch 1'])}, setup, visitors: false},
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: ['/etc/lab/ten-visitors', 'curl -si http://shop.example/'],
    file: {},
    async check({on, stat, pause, wrong}) {
      const now = await stat('servers');
      if (!now.web1 || !now.web2 || !now.web3) return '<p>All three servers belong in the list. Put the missing line back, or choose <strong>Reset</strong>.</p>';
      const swap = async (names, conf) => { for (const name of names) await on(name, `cp /etc/lab/${conf}.conf /etc/nginx/nginx.conf; nginx -s reload`); await pause(1200); };
      // First as the learner sees it, with every server full. Then only web2 is full, and at the end all three again.
      await swap(all, 'full');
      const sum = +(/requests in all: (\d+)/.exec((await on('lb', '/etc/lab/ten-visitors')).text)?.[1] ?? 0);
      if (!sum) return '<p>The ten visitors did not reach the servers. Choose <strong>Test the file</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
      if (sum > 20) return `<p>Ten visitors made ${sum} requests to servers that were all overloaded. ${wrong ? 'Each visitor makes one request, and the retries come on top. How many retries leave you with two requests for each visitor?' : 'Which line says how often the balancer tries again?'}</p>`;
      await swap(['web1', 'web3'], 'good');
      const codes = (await on('lb', 'for i in 1 2 3 4 5 6 7 8 9; do curl -s -o /dev/null -w "%{http_code} " http://10.0.1.1/; done')).text;
      await swap(['web1', 'web3'], 'full');
      if (/503/.test(codes)) return sum <= 10 ? '<p>Overloaded servers get no extra requests now. But when only web2 failed, its visitors got an error, although web1 and web3 worked. One more try would have helped them.</p>'
        : '<p>When only web2 failed, its visitors got an error, because the next try went to web2 as well. Put back the line that sends a retry to another server.</p>';
      return /200/.test(codes) ? null : '<p>The check could not get a page from web1 or web3. Choose <strong>Reset</strong>, and try again.</p>';
    },
    answer: '<p>One retry is enough to reach another server, and a visitor never makes more than two requests:</p><pre class="code-block">  retries 1</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'Ten visitors now make 20 requests when every server is overloaded. When only web2 failed, its visitors got a page from another server.',
  },
});
