// 9.3 Both think they are in charge. lb2 drops lb's messages, so it takes the address after about 3.4 s. lb still hears lb2, whose
// priority is lower, so lb goes on, and tells the network that the address is on lb: the visitors go to lb2 for a moment, or not at all.
import { mountLesson } from '../../lesson.mjs';
import { pair, holds, holders, held, settled } from './shared.mjs';

const open = `flush ruleset
table ip filter {
  chain input {
    type filter hook input priority 0; policy accept;
  }
}
`, strict = `flush ruleset
table ip filter {
  chain input {
    type filter hook input priority 0; policy drop;
    ct state established accept
    icmp type echo-request accept
    tcp dport 80 accept
  }
}
`, FILE = '/etc/lab/firewall.conf', scene = rules => pair({files: {[`lb2:${FILE}`]: rules}, setup: [['lb2', `nft -f ${FILE}`]]});
mountLesson({
  right: 'C',
  example: {
    scene: scene(open),
    hosts: ['lb2', 'lb', 'visitor'],
    rows: ['lb', 'lb2'],
    chips: [holds, 'nft list ruleset', 'nft flush ruleset', 'timeout 5 tcpdump -n -i eth0 vrrp', 'curl -s http://10.0.1.100/'],
    run: {
      on: 'lb2', command: 'nft add rule ip filter input ip protocol vrrp drop', note: 'lb2 no longer hears lb.',
      until: (list, seconds) => seconds >= 9 && list.length >= 8,
      then: [['lb', holds], ['lb2', holds]],
      async after({list, on}) {
        const now = await holders(on), cut = list.filter(v => v.code !== '200').length, spare = list.filter(v => v.server === 'lb2').length;
        if (now !== 'lb lb2') return {odd: 'This run was unusual: only one balancer held the address. Choose Run to see it again.'};
        return {text: `In your run, lb and lb2 both held 10.0.1.100 at the end. Of ${list.length} visitors, ${spare || 'none'} went to lb2${cut ? `, and ${cut} got no answer` : ''}.`};
      },
    },
  },
  fix: {
    // Both have the address from the start, so that Check never comes before the fault.
    scene: {...scene(strict), ready: settled('lb2')},
    hosts: ['lb2', 'lb', 'visitor'],
    rows: ['lb', 'lb2'],
    chips: [holds, 'nft list ruleset', 'timeout 5 tcpdump -n -i eth0 vrrp'],
    file: {host: 'lb2', path: FILE, name: 'firewall', test: `nft -c -f ${FILE}`, reload: `nft -f ${FILE}`, keys: true},
    async check({on, pause, wrong}) {
      for (const host of ['lb', 'lb2']) if ((await on(host, 'pgrep keepalived')).code) return `<p>keepalived does not run on ${host} now. Then the shop has no spare. Choose <strong>Reset</strong>, and change only the firewall's file.</p>`;
      // While the firewall reloads, one message can slip through: lb2 lets go, and takes the address again 4 s later. So watch for 6 s.
      let only = await held({on, pause}, 'lb', 8);
      for (let i = 0; only && i < 6; i++) { await pause(1000); only = await holders(on) === 'lb'; }
      if (!only) return await holders(on) === 'lb lb2' ? (wrong ? '<p>Both still hold the address. The firewall drops everything that no line accepts. Which protocol do the balancers use to talk to each other?</p>'
        : '<p>Both balancers hold the address, so lb2 still does not hear lb. Which messages does the firewall let in?</p>') : '<p>lb should hold the address now, and lb2 should wait. Choose <strong>Reset</strong>, and change only the firewall\'s file.</p>';
      // Port 22 has no program. A firewall that drops gives no answer there; without one the answer "refused" comes at once.
      if ((await on('visitor', 'timeout 1 bash -c "exec 3<>/dev/tcp/10.0.1.2/22" 2>/dev/null')).code !== 124) return '<p>lb2 hears lb again, but its firewall now lets everything in. It should go on dropping the rest: let in only the messages that are missing.</p>';
      if ((await on('visitor', 'curl -s -f -m 3 http://10.0.1.2/')).code) return '<p>lb2 hears lb again, but visitors no longer get through to port 80 on lb2. It could not take over. Put that line back.</p>';
      return null;
    },
    answer: '<p>No line of the firewall lets the balancers\' messages in. Add this one below the line for port 80:</p><pre class="code-block">    ip protocol vrrp accept</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'lb2 hears lb again, sees the higher priority, and has given the address up. Its firewall still drops everything else.',
  },
});
