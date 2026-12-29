// Task 19. Two faults behind one address: web2 is stopped and still in the rule (refused at once), and web1's default route
// leads to lb2 (a wait of 3 s). The answer of part 2 was tried in the guest: with jhash, all of one visitor's requests go to one server.
import { mountTask } from '../../lesson.mjs';
import { PATH, rules, file, service, next, good, late, lateHint } from './shared.mjs';

mountTask({
  fix: {
    scene: {balancer: false, files: {['lb:' + PATH]: rules()}, visitors: {to: '10.0.9.1'},
      setup: [...service, ['web2', 'nginx -s stop'], ['web1', 'ip route replace default via 10.0.2.2']]},
    hosts: ['web1', 'web3', 'lb', 'visitor', 'web2'],
    chips: ['ip route', 'ss -ltn', 'nft list ruleset', 'curl -s http://10.0.9.1/', 'tail -n 3 /var/log/nginx/access.log'],
    file,
    async check({visitors, on}) {
      const list = await next(visitors), seen = new Set(list.map(v => v.server)), bad = list.filter(v => v.code !== '200');
      if (seen.has('web2')) return '<p>web2 answers again, but it should stay off for the repair. Choose <strong>Reset</strong>, and let the rule leave it out.</p>';
      const rule = (await on('lb', 'nft list ruleset')).text;
      if (good(list) && late(list, rule)) return `<p>Every visitor gets a page now, but some wait. ${lateHint}</p>`;
      if (good(list) && seen.has('web1') && seen.has('web3')) return null;
      if (good(list)) return `<p>Every visitor gets a page, but only from ${[...seen][0]}. Both web1 and web3 run, and both should answer.</p>`;
      const slow = bad.some(v => v.ms > 1500), quick = bad.some(v => v.ms <= 1500);
      if (slow && quick) return '<p>Both faults are still there. Some visitors are turned away at once, and others wait three seconds. When does a server refuse at once, and when does an answer get lost?</p>';
      if (slow) return '<p>Nobody is turned away at once any more, but some visitors still wait and get no answer. Their requests reach a server that works. Which way does its answer take? Compare the routes of web1 and web3.</p>';
      if (/10\.0\.2\.12/.test(rule)) return '<p>Nobody waits three seconds any more, but some visitors are still turned away at once. The rule still names a server that is off.</p>';
      return '<p>Some visitors are still turned away at once. Does every number that the counter gives have a server in the map?</p>';
    },
    answer: '<p>The rule still names web2. Two servers are left, so this is the end of the rule:</p><pre class="code-block">numgen inc mod 2 map {\n  0 : 10.0.2.11 . 80,\n  1 : 10.0.2.13 . 80\n}</pre><p>Choose <strong>Reload</strong>. The answers of web1 go to lb2, and not to lb. Run this on web1:</p><pre class="code-block">ip route replace default via 10.0.2.1</pre>',
    passed: 'The rule leaves web2 out, and the answers of web1 come back through lb. Every visitor gets a page.',
  },
  question: {
    accept: /^jhash( ip saddr( mod \d+)?)?$/,
    replies: [
      [/symhash/, '<p>That is the other word in that part of the manual. It takes no address: it is calculated from the packet as a whole. Look at the two examples there, and find the one that uses the source address.</p>'],
      [/random|numgen/, '<p>A random number is another one each time, and does not depend on the visitor. Look at the part of the manual after the one on <code>numgen</code>.</p>'],
      [/saddr/, '<p>That is the visitor\'s address, the source of the packet. Which word stands before it in the example, and makes a number of it?</p>'],
    ],
    other: '<p>Not that one. The manual has a part on hash expressions, right after the one on <code>numgen</code>. Its first example shares the load by the source address.</p>',
    answer: '<p>The word is <code>jhash</code>. The part of the manual is called "Hash expressions".</p>',
    right: '<strong>Right.</strong> With <code>jhash</code> the number is calculated from the visitor\'s address, so it is the same each time. In Kubernetes, a Service has a setting for the same wish, <code>sessionAffinity</code>.',
  },
});
