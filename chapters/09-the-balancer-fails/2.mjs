// 9.2 The program dies, the machine lives. Without a check keepalived goes on, so the address stays on lb for good.
import { mountLesson } from '../../lesson.mjs';
import { pair, keepalived, file, holds, held, settled, SCRIPTS, script, START } from './shared.mjs';

const own = SCRIPTS + script('balancer_works', 'haproxy');
mountLesson({
  right: 'B',
  example: {
    scene: pair(),
    hosts: ['lb', 'lb2', 'visitor'],
    rows: ['lb', 'lb2'],
    chips: [holds, 'pgrep haproxy', 'pgrep keepalived', 'haproxy -D -f /etc/haproxy/haproxy.cfg', 'curl -s http://10.0.1.100/'],
    run: {
      on: 'lb', command: 'pkill haproxy', note: 'HAProxy on lb stops now.',
      until: (list, seconds) => seconds >= 12 && list.length >= 12,
      after({list}) {
        const errors = list.filter(v => v.code !== '200').length;
        if (list.at(-1).code === '200') return {odd: 'This run was unusual: visitors still got pages. Choose Run to see it again.'};
        return {text: `In your run, ${errors} visitors got an error in 12 seconds, and lb2 answered nobody.`};
      },
    },
  },
  fix: {
    scene: pair({lb: keepalived({state: 'MASTER', priority: 110, before: own}), after: [['lb', 'pkill haproxy']], ready: settled('lb')}),
    hosts: ['lb', 'lb2', 'visitor'],
    rows: ['lb', 'lb2'],
    chips: [holds, 'pgrep haproxy', 'curl -s http://10.0.1.100/'],
    file: file('lb'),
    async check({on, pause, visitors, wrong}) {
      const lab = {on, pause}, running = async () => (await on('lb', 'pgrep haproxy')).code === 0;
      if ((await on('lb', 'pgrep keepalived')).code) return '<p>keepalived has stopped on lb. It has to run, to take the address back later. Choose <strong>Reset</strong>, and change only its file.</p>';
      if (await running()) return '<p>HAProxy runs on lb again, so the shop is open. It could stop again at night. Choose <strong>Reset</strong>, and let keepalived notice it by itself.</p>';
      if (!await held(lab, 'lb2', 8)) return wrong ? '<p>The file says what the script is, but not which address depends on it. Which part of step 3 stands inside <code>vrrp_instance</code> and is missing here? It needs the name that this file gives the script.</p>'
        : '<p>HAProxy is off on lb, and lb still holds the address. The file has a script. Does anything use it?</p>';
      // Now both ways: HAProxy comes back on lb, and stops again.
      await on('lb', START);
      const back = await held(lab, 'lb', 12);
      await on('lb', 'pkill haproxy');
      if (!back) return '<p>lb2 answers now, but lb does not take the address back when its HAProxy runs. The check started HAProxy on lb to see that. Are the priority and the script as they were?</p>';
      if (!await held(lab, 'lb2', 8)) return '<p>The check started HAProxy on lb and stopped it again. This time lb kept the address. Choose <strong>Check</strong> once more.</p>';
      const list = (await visitors(6, 30000)).slice(2);
      return list.length < 4 || list.some(v => v.server !== 'lb2') ? '<p>lb2 holds the address, but some visitors still get no page. Choose <strong>Check</strong> once more.</p>' : null;
    },
    answer: '<p>The file has a script, but the address does not depend on it. These lines belong inside <code>vrrp_instance</code>, after the last line of <code>virtual_ipaddress</code>:</p><pre class="code-block">  track_script {\n    balancer_works\n  }</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'lb gives up the address when its HAProxy stops. The check also started HAProxy on lb and stopped it again: lb took the address back, and lb2 took over once more.',
  },
});
