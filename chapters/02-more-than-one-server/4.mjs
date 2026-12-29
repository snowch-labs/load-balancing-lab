// 2.4 Read its statistics. The nine visits come when the checks have found the server that is off, so nobody gets an error. There is
// no row of visitors: it would show the idle server before the statistics do.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { FILE, ask } from './shared.mjs';

const file = shop().replace('backend servers\n  balance', 'frontend stats\n  bind 10.0.2.1:8404\n  stats uri /stats\n\nbackend servers\n  balance');
const numbers = "curl -s 'http://10.0.2.1:8404/stats;csv' | cut -d, -f1,2,8,18";
const without = name => ({files: {[FILE]: file}, setup: [[name, 'nginx -s stop']], visitors: false, after: [
  ['lb', `i=0; until echo "show stat" | socat stdio /run/haproxy.sock | grep -q "${name},.*,DOWN,"; do i=$((i + 1)); [ $i -gt 60 ] && break; sleep 0.3; done`],
  ['visitor', 'for i in $(seq 9); do curl -s http://shop.example/; done']]});

mountLesson({
  right: 'B',
  example: {
    scene: without('web3'),
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: [numbers, 'curl -s http://shop.example/', 'nginx'],
    run: {on: 'lb', command: numbers, shows: /web1,[1-9]\d*,UP\n.*web2,[1-9]\d*,UP\n.*web3,0,DOWN/},
  },
  fix: {
    scene: without('web1'),
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: [numbers, 'nginx', 'curl -s http://shop.example/'],
    async check({on, stat, pause, wrong}) {
      const {text} = await on('lb', 'for n in 1 2 3; do curl -s -m 2 -o /dev/null http://10.0.2.1$n/ || echo off:web$n; done');
      const off = [...text.matchAll(/off:(web\d)/g)];
      if (off.length > 1) return '<p>More than one web server is off now. The statistics say <code>DOWN</code> for each of them, a few seconds after it stopped.</p>';
      if (off.length) return wrong ? '<p>One server is still off. In the statistics, look for the line with <code>DOWN</code> and no visits. The host\'s name is in the second column. Run <code>nginx</code> on that host.</p>'
        : '<p>One server is still off. Which one has had no visits, and what is its state?</p>';
      const all = now => ['web1', 'web2', 'web3'].every(name => now[name]?.startsWith('UP'));
      let now = await stat('servers');
      for (let i = 0; i < 50 && !all(now); i++) { await pause(250); now = await stat('servers'); }
      if (!all(now)) return '<p>All three web servers run, but the balancer does not use them all. Choose <strong>Reset</strong>, and try again.</p>';
      const {errors, servers} = await ask(on);
      return errors.length || servers.size < 3 ? '<p>The balancer has only just found the server again. Choose <strong>Check</strong> once more.</p>' : null;
    },
    answer: '<p>The statistics have the line <code>servers,web1,0,DOWN</code>: web1 has had no visits, and it is off. On web1, run:</p><pre class="code-block">nginx</pre><p>Then choose <strong>Check</strong>.</p>',
    passed: 'web1 runs again. The balancer noticed it by itself, and now all three servers share the visits.',
  },
});
