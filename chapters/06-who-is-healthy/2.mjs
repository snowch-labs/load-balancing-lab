// 6.2 A check that asks the right question. In the example the check only connects, and web2 has lost its pages (404). In the
// fix the check asks for a page, but not for the one that fails: /cart comes from a second program, which is off on web3 (502).
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { fromFiles, withCart, everyWeb, basics, settle } from './shared.mjs';

const stat = 'echo "show stat" | socat stdio /run/haproxy.sock | cut -d, -f1,2,18,37,38';
const cart = 'nginx -c /etc/lab/cart.conf';

mountLesson({
  right: 'B',
  example: {
    scene: {files: {...fromFiles, 'lb:/etc/haproxy/haproxy.cfg': shop()}, setup: everyWeb('nginx -s reload')},
    hosts: ['lb', 'web2', 'visitor'],
    chips: ['curl -i http://10.0.2.12/', 'mv /srv/old /srv/www', 'ls /srv', stat],
    run: {
      on: 'web2', command: 'mv /srv/www /srv/old', note: 'web2 loses its pages now.',
      // Six checks of web2 are over by then: twice as many as HAProxy needs to take a server out.
      until: (list, seconds) => seconds > 12 && list.length >= 9,
      async after({list, stat}) {
        const errors = list.filter(v => v.code !== '200').length, {web2} = await stat('servers');
        if (web2 !== 'UP' || !errors) return {odd: 'This run was unusual: web2 did not go on with errors. Choose Run to see it again.'};
        return {text: `In your run, ${errors} of ${list.length} visitors got an error, and HAProxy still says that web2 is UP.`};
      },
    },
  },
  fix: {
    scene: {files: {...withCart, 'lb:/etc/haproxy/haproxy.cfg': shop({}, {backend: ['option httpchk GET /']})},
      setup: [...everyWeb('nginx -s reload'), ['web1', cart], ['web2', cart]], visitors: {path: '/cart'}},
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: ['curl -i http://10.0.2.13/', 'curl -i http://10.0.2.13/cart', stat],
    file: {},
    async check(tools) {
      const {on, stat, visitors, wrong} = tools, first = await stat('servers'), hint = basics(first);
      if (hint) return hint;
      const blind = Object.keys(first).filter(name => first[name] === 'no check');
      if (blind.length) return `<p>The balancer does not check ${blind.join(' and ')}. Every line that begins with <code>server</code> needs <code>check</code> at its end.</p>`;
      if ((await on('web3', 'curl -s -o /dev/null -w "%{http_code}" http://10.0.2.13/cart')).text.trim() === '200') return '<p>web3 can make the cart page again, so there is nothing left for the check to find. The program should stay off: choose <strong>Reset</strong>, and change only the balancer\'s file.</p>';
      const {now, checks, good} = await settle(tools, now => now.web3.startsWith('DOWN') && now.web1 === 'UP' && now.web2 === 'UP');
      if (!good && !now.web3.startsWith('DOWN')) {
        if (/L4/.test(checks.web3)) return '<p>The check only connects now, and web3 accepts that. The check has to ask for a page.</p>';
        return wrong ? '<p>On lb, ask web3 for both pages: the one in the line with <code>httpchk</code>, and the one that the visitors want. Which of them shows the fault?</p>'
          : '<p>web3 still passes its checks. Which page does the check ask for, and which page do the visitors ask for?</p>';
      }
      if (!good) return '<p>web3 gets no more visitors, but a server that works has failed its check too. The check has to ask for a page that web1 and web2 answer without an error.</p>';
      // A visitor who came before the check knew may still be on the way, so the first two do not count.
      const list = (await visitors(8, 30000)).slice(2);
      return list.length < 6 || list.some(v => v.code !== '200') ? '<p>The balancer knows about web3, but some visitors still get an error. Choose <strong>Check</strong> once more.</p>' : null;
    },
    answer: '<p>The check asks for the front page, which web3 still has. It should ask for the page that the visitors need:</p><pre class="code-block">  option httpchk GET /cart</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The check now asks for the cart. The balancer found that web3 cannot make it, and every visitor gets the cart from web1 or web2.',
  },
});
