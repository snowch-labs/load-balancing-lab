// 19.1 The kernel as a balancer. IPVS with masquerading on lb, and no HAProxy. In the part to fix, web3's default route
// leads to lb2, which does not forward: the request arrives, and the answer is lost.
import { mountLesson } from '../../lesson.mjs';
import { impatient, next, good } from './shared.mjs';

const ipvs = ['lb', 'ipvsadm -A -t 10.0.1.1:80 -s rr; for n in 1 2 3; do ipvsadm -a -t 10.0.1.1:80 -r 10.0.2.1$n:80 -m; done'];

mountLesson({
  right: 'B',
  example: {
    scene: {balancer: false, setup: [impatient, ipvs]},
    hosts: ['web1', 'lb', 'visitor', 'web2', 'web3'],
    chips: ['tail -n 3 /var/log/nginx/access.log', 'ip route', 'ipvsadm -Ln', 'ss -ltn', 'curl -s http://shop.example/'],
    run: {
      on: 'web1', command: 'tail -n 3 /var/log/nginx/access.log', shows: /^10\.0\.1\.10 .*"GET \/ HTTP\/1\.1" 200/m,
      before: list => list.length >= 9, until: list => list.length >= 1,
    },
  },
  fix: {
    scene: {balancer: false, setup: [impatient, ipvs, ['web3', 'ip route replace default via 10.0.2.2']]},
    hosts: ['web3', 'web1', 'web2', 'lb', 'visitor'],
    chips: ['ip route', 'ipvsadm -Ln', 'ss -ltn', 'tail -n 3 /var/log/nginx/access.log', 'curl -s http://shop.example/'],
    async check({on, visitors, wrong}) {
      const listed = (await on('lb', 'ipvsadm -Ln')).text;
      if (!/10\.0\.2\.13:80/.test(listed)) return '<p>web3 is no longer in the list on lb, so it gets no visitors. It should answer again: choose <strong>Reset</strong>, and leave the list as it is.</p>';
      const list = await next(visitors);
      if (good(list) && new Set(list.map(v => v.server)).size === 3) return null;
      if (good(list)) return '<p>Every visitor gets a page, but not all three servers answer. On lb, <code>ipvsadm</code> with <code>-Ln</code> shows the list: all three belong there, with the same weight.</p>';
      const back = (await on('web3', 'ip route get 10.0.1.10')).text;
      if (!/via 10\.0\.2\.1 /.test(back)) return wrong ? '<p>The answers of web3 do not reach lb. Run <code>ip</code> with <code>route</code> on web3 and on web1. Where does the line that begins with <code>default</code> lead on each?</p>'
        : '<p>Some visitors still get no answer. The log on web3 shows whether their requests arrive. Which way do the answers take from web3?</p>';
      return '<p>web3 sends its answers to lb now, but some visitors still get no page. Look at which server is missing in the row of visitors. If you changed other things, choose <strong>Reset</strong> and begin again.</p>';
    },
    answer: '<p>On web3, the default route leads to 10.0.2.2, which is lb2. The answers have to go to lb. Run this on web3:</p><pre class="code-block">ip route replace default via 10.0.2.1</pre><p>Then choose <strong>Check</strong>.</p>',
    passed: 'The answers of web3 come back through lb again. lb puts its own address in as the sender, and the visitors accept them.',
  },
});
