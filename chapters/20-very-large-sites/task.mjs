// The task of chapter 20. web3 is new: only lb's table has it. It lacks the shared address (20.1), and lb2's table lacks it, so the
// two balancers choose differently (20.2).
import { mountTask } from '../../lesson.mjs';
import { SHARED, quiet, table, tableOf, addressHint, pair, takeOver } from './shared.mjs';

const all = ['10.0.2.11', '10.0.2.12', '10.0.2.13'];

mountTask({
  fix: {
    scene: pair(quiet('web1'), quiet('web2'), quiet('web3', ''), table('lb', 'sh', all), table('lb2', 'sh', all.slice(0, 2))),
    hosts: ['web3', 'web1', 'web2', 'lb', 'lb2', 'inside'],
    chips: ['ipvsadm -Ln', 'ip -br addr', `curl -s -m 2 http://${SHARED}/`],
    async check(tools) {
      const {on} = tools, first = await tableOf(on, 'lb'), second = await tableOf(on, 'lb2');
      if (!first.how || all.some(address => !first.servers.includes(address))) return '<p>lb no longer has all three servers in its table. Choose <strong>Reset</strong>: what lb has is right.</p>';
      for (const name of ['web3', 'web1', 'web2']) { const hint = await addressHint(on, name); if (hint) return hint; }
      const broken = await takeOver(tools);
      if (typeof broken === 'string') return broken;
      const missing = all.some(address => !second.servers.includes(address));
      if (!broken && !missing) return null;
      return '<p>Every visitor gets pages while lb works. Then the check cut lb off, and lb2 took over' + (broken ? ', and connections broke. ' : '. lb2 does not send visitors to all three servers. ') +
        (missing || first.how !== second.how ? 'Compare the two tables: what does lb have that lb2 does not?</p>' : 'Both tables have the same servers, so look at their order: it has to be the same.</p>');
    },
    answer: `<p>web3 lacks the shared address. Run this on web3:</p><pre class="code-block">ip addr add ${SHARED}/32 dev lo</pre><p>And lb2 does not know web3. Run this on lb2:</p><pre class="code-block">ipvsadm -a -t ${SHARED}:80 -r 10.0.2.13 -g</pre><p>Then choose <strong>Check</strong>.</p>`,
    passed: 'web3 answers its visitors, and both balancers choose the same server for each. The check cut lb off, and no connection broke.',
  },
  question: {
    accept: /^(ipvsadm )?(-i|--ipip|-i, ?--ipip|-i (or|and) --ipip)$/,
    replies: [
      [/^-?-?(g|gatewaying)$/, 'That is direct routing, which the shop uses now: it needs the servers on the balancer\'s own network. Look at the options that stand next to it.'],
      [/^-?-?(m|masquerading)$/, 'With masquerading, the answers go back through the balancer. Look at the options that stand next to it.'],
      [/tun-|^-?-?(tunnel|tunneling|tunnelling)$/, 'You are in the right place in the manual. Which option turns tunnelling on?'],
      [/^(i|ipip|-ipip)$/, 'You found it. Type it as you would in a command, with what stands in front of it.'],
    ],
    other: 'Not that one. Look in the manual for the option <code>-g</code>. The other ways to pass on packets stand beside it.',
    answer: 'It is <code>-i</code>, or in full <code>--ipip</code>.',
    right: '<strong>Right.</strong> With <code>-i</code> the balancer packs each packet into another one, addressed to the server. That can cross routers, and the server still answers the visitor directly. The server has to unpack it, so it needs a tunnel interface as well as the shared address.',
  },
});
