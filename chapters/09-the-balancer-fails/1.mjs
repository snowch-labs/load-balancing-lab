// 9.1 A second one takes over. The command cuts lb off right after a visitor has gone, so that no request is half done: the visitors come a second apart, because
// the command takes a while on a slow computer. The next
// visitor's first knock is lost, and is repeated after 1 s, 3 s and 7 s: lb2 has the address after about 3.4 s.
import { mountLesson } from '../../lesson.mjs';
import { pair, keepalived, file, holds, held, settled } from './shared.mjs';

const NEW = '10.0.1.150';
mountLesson({
  right: 'C',
  example: {
    scene: pair({gap: 1}),
    hosts: ['lb', 'lb2', 'visitor'],
    rows: ['lb', 'lb2'],
    chips: [holds, 'ip link set eth0 up', 'ip link set eth0 down', 'curl -s http://10.0.1.100/', 'cat /etc/keepalived/keepalived.conf'],
    run: {
      on: 'lb', command: 'ip link set eth0 down', note: 'lb is cut off now.',
      before: list => list.length >= 4 && list.at(-1).code === '200',
      until: list => list.length >= 6 && list.slice(-5).every(v => v.server === 'lb2'),
      after({list}) {
        const bad = list.filter(v => v.code !== '200').length, wait = Math.max(...list.map(v => v.ms)) / 1000;
        if (bad || wait < 1) return {odd: 'This run was unusual: a visitor got no answer, or nobody waited. Choose Run to see it again.'};
        return {text: `In your run, one visitor waited ${wait.toFixed(1)} seconds, and lb2 answered.`};
      },
    },
  },
  fix: {
    scene: pair({address: NEW, lb: keepalived({state: 'MASTER', priority: 110, address: NEW}), after: [['lb', 'ip link set eth0 down']], ready: settled('lb2')}),
    hosts: ['lb2', 'lb', 'visitor'],
    rows: ['lb', 'lb2'],
    chips: [holds, 'cat /etc/keepalived/keepalived.conf', `curl -s -m 3 http://${NEW}/`],
    file: file('lb2'),
    async check({on, pause, visitors, text}) {
      if (/state UP/.test((await on('lb', 'ip link show dev eth0')).text)) return '<p>lb is connected again. It has to stay off for the repair: choose <strong>Reset</strong>, and change only the file on lb2.</p>';
      const id = words => /^\s*virtual_router_id\s+(\d+)/m.exec(words)?.[1];
      if (id(text) !== id((await on('lb', 'cat /etc/keepalived/keepalived.conf')).text)) return '<p>The two files no longer have the same <code>virtual_router_id</code>. With different numbers they do not belong together, so both would hold the address when lb is back.</p>';
      if (!await held({on, pause}, 'lb2', 8, NEW)) return '<p>lb2 does not hold the address that the visitors use. Which address do they use, and which one does lb2 take? The list of addresses on lb2 shows it: see the first command under <strong>Terminals</strong>.</p>';
      const list = (await visitors(6, 30000)).slice(2);
      return list.length < 4 || list.some(v => v.server !== 'lb2') ? '<p>lb2 holds the address, but some visitors still get no page. Choose <strong>Check</strong> once more.</p>' : null;
    },
    answer: `<p>The file on lb2 still has the shop's old address. The line inside <code>virtual_ipaddress</code> should be:</p><pre class="code-block">    ${NEW}/24</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>`,
    passed: 'lb2 now takes the address that the visitors use, so the shop is open while lb is off. When lb comes back, it takes the address again.',
  },
});
