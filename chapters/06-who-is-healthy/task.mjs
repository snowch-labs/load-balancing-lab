// The task of chapter 6. Three faults, one from each of 6.1, 6.2 and 6.3: web2 has no check; the check asks for / and not for
// /cart; and it is too strict for web1's cart, which shows only when it asks for /cart.
import { mountTask } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { withCart, everyWeb, basics, settle } from './shared.mjs';

const stat = 'echo "show stat" | socat stdio /run/haproxy.sock | cut -d, -f1,2,18,37,38,39';
const cart = 'nginx -c /etc/lab/cart.conf', strict = 'check inter 500ms';

mountTask({
  fix: {
    scene: {files: {...withCart, 'lb:/etc/haproxy/haproxy.cfg': shop({web1: strict, web2: '', web3: strict}, {backend: ['option httpchk GET /']})},
      setup: [...everyWeb('nginx -s reload'), ['web1', cart], ['web3', cart], ['web1', 'tc qdisc add dev lo root netem delay 200ms']], visitors: {path: '/cart'}},
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: [stat, 'curl -i http://10.0.2.12/cart', "curl -s -o /dev/null -w '%{time_total}\\n' http://10.0.2.11/cart"],
    file: {},
    async check(tools) {
      const {on, stat, visitors, wrong} = tools, first = await stat('servers'), hint = basics(first);
      if (hint) return hint;
      if (first.web2 === 'no check') return wrong ? '<p>Compare the three lines that begin with <code>server</code>. Lesson 6.1 has shown what one of them lacks.</p>'
        : '<p>The balancer still sends visitors to web2, whatever web2 answers. Nothing tells it to look.</p>';
      const blind = Object.keys(first).filter(name => first[name] === 'no check');
      if (blind.length) return `<p>The balancer does not check ${blind.join(' and ')} any more. All three servers need a check.</p>`;
      if ((await on('web2', 'curl -s -o /dev/null -w "%{http_code}" http://10.0.2.12/cart')).text.trim() === '200') return '<p>web2 can make the cart page now, so there is nothing left for the check to find. Choose <strong>Reset</strong>, and change only the balancer\'s file.</p>';
      const {now, checks, good} = await settle(tools, (now, checks) => now.web2.startsWith('DOWN') && now.web3 === 'UP' && now.web1 === 'UP' && /L[47]OK/.test(checks.web1), 14);
      if (!now.web2.startsWith('DOWN')) return '<p>web2 passes its checks, but its visitors get an error. The check does not see what the visitors see. Lesson 6.2 is about this.</p>';
      if (!good && now.web3.startsWith('DOWN')) return '<p>web3 works, but it fails its checks too. The check has to ask for a page that a good server answers without an error.</p>';
      if (!good) return wrong ? '<p>web1 fails its checks. Under <strong>Terminals</strong>, on lb, find out how long web1 takes for the cart page, and compare that with the time in its line. Lesson 6.3 is about this.</p>'
        : '<p>web2 gets no visitors now, and that is right. But web1 gets none either, although its cart page is correct. Why does it fail its checks?</p>';
      const list = (await visitors(12, 40000)).slice(2);
      if (list.length < 8 || list.some(v => v.code !== '200')) return '<p>The checks are right, but some visitors still get an error. Choose <strong>Check</strong> once more.</p>';
      return list.some(v => v.server === 'web1') && list.some(v => v.server === 'web3') ? null : '<p>Every visitor gets the cart, but not from both servers that can make it. web1 and web3 should both get visitors, all the time.</p>';
    },
    answer: `<p>Three changes are needed. web2 needs a check, the check has to ask for the cart, and web1 needs more than half a second to answer:</p><pre class="code-block">  option httpchk GET /cart
  server web1 10.0.2.11:80 check inter 2s
  server web2 10.0.2.12:80 check inter 2s
  server web3 10.0.2.13:80 check inter 2s</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>`,
    passed: 'Every visitor gets the cart, from web1 or web3. The balancer goes on checking web2, and uses it again when it can make the cart.',
  },
  question: {
    accept: /^`?timeout check`?( \S+)?$/,
    replies: [
      [/^`?(fast|down)?inter\b/, '<p>That is the time between two checks. Read to the end of its description: it is also the time limit, but only when another setting is missing. Which one?</p>'],
      [/^`?(fall|rise)\b/, '<p>That is a number of checks, not a time. Look for the setting that the description of <code>inter</code> names.</p>'],
      [/^`?timeout\b/, '<p>The first word is right, but this is another time limit. Which one does the description of <code>inter</code> name?</p>'],
    ],
    other: '<p>Not that one. In the manual, read the whole description of <code>inter</code>. It names the setting that takes over when you give the checks a time limit of their own.</p>',
    answer: '<p>The description of <code>inter</code> names this setting:</p><pre class="code-block">timeout check</pre>',
    right: '<p>Right. With this line in the file, a server has two seconds to answer, however often the balancer asks:</p><pre class="code-block">timeout check 2s</pre>',
  },
});
