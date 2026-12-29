// 20.2 Open connections when a balancer fails. Both balancers choose with the hash sh and take over connections that they do not
// know (sloppy_tcp). keepalived moves the address about 3 s after lb is cut off.
import { mountLesson } from '../../lesson.mjs';
import { SHARED, quiet, table, tableOf, pair, takeOver } from './shared.mjs';

const servers = ['web1', 'web2', 'web3'], addresses = ['10.0.2.11', '10.0.2.12', '10.0.2.13'];
const scene = second => pair(...servers.map(name => quiet(name)), table('lb', 'sh', addresses), table('lb2', second, addresses));

mountLesson({
  right: 'B',
  example: {
    scene: scene('sh'),
    hosts: ['lb2', 'lb', 'web1', 'web2', 'web3', 'inside'],
    chips: ['ipvsadm -Ln', 'ip -br addr', 'ip link set eth1 down', 'ip link set eth1 up'],
    run: {
      on: 'lb', command: 'ip link set eth1 down', note: 'lb is cut off now.',
      before: list => list.length >= 8 && list.slice(-8).every(v => v.code === '200') && servers.every(name => list.slice(-8).some(v => v.server === name)),
      until: list => list.length >= 16,
      after({list}) {
        const errors = list.filter(v => v.code !== '200').length, longest = Math.max(0, ...list.map(v => v.ms));
        if (errors) return {odd: 'This run was unusual: a connection broke. Choose Run to see it again.'};
        return {text: `In your run, no connection broke. The longest wait for a page was ${(longest / 1000).toFixed(1)} seconds.`,
          odd: list.length < 16 || longest < 1500 ? 'This run was unusual: lb2 did not take over as it should. Choose Run to see it again.' : ''};
      },
    },
  },
  fix: {
    scene: scene('rr'),
    hosts: ['lb2', 'lb', 'web1', 'web2', 'web3', 'inside'],
    chips: ['ipvsadm -Ln', 'ip -br addr'],
    async check(tools) {
      const first = await tableOf(tools.on, 'lb'), second = await tableOf(tools.on, 'lb2');
      for (const [name, {how, servers: listed}] of [['lb', first], ['lb2', second]])
        if (!how || addresses.some(address => !listed.includes(address))) return `<p>${name} no longer has all three servers in its table. Choose <strong>Reset</strong>, and change only how it chooses.</p>`;
      const broken = await takeOver(tools);
      if (typeof broken === 'string') return broken;
      if (!broken) return null;
      return `<p>The check cut lb off, and connections broke. ` + (first.how !== second.how ? 'Both balancers have the same servers. What else stands in their tables? Run this on lb and on lb2, and compare the lines that begin with TCP:</p><pre class="code-block">ipvsadm -Ln</pre>'
        : first.how === 'rr' ? 'Both choose in the same way now, but in turn: that depends on how many connections each one has seen. Which way of choosing looks only at the visitor?</p>'
        : 'Both choose in the same way, so look at the servers in both tables: they have to stand in the same order. If you are not sure, choose <strong>Reset</strong>.</p>');
    },
    answer: `<p>lb2 chooses in turn (<code>rr</code>), and lb with the hash <code>sh</code>. Run this on lb2:</p><pre class="code-block">ipvsadm -E -t ${SHARED}:80 -s sh</pre><p>Then choose <strong>Check</strong>.</p>`,
    passed: 'The check cut lb off. lb2 took over, chose the same server for each visitor, and no connection broke. lb is back now.',
  },
});
