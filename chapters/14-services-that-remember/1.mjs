// 14.1 Keep a visitor on one server. In the fix, web3 has no cookie value. HAProxy then sends an empty cookie with the answers of web3, so a
// visitor who put tea in a basket there pays at web1 or web2 (seen in the guest: about every second visitor gets 404).
import { mountLesson } from '../../lesson.mjs';
import { basketShop, cookies, shopping, said, DOWN } from './shared.mjs';

mountLesson({
  right: 'B',
  example: {
    scene: basketShop(),
    hosts: ['web1', 'web2', 'web3', 'visitor', 'lb'],
    chips: ['cat /etc/lab/shop', 'ls /srv', 'cat /srv/anna', 'curl -s http://shop.example/anna/basket'],
    run: {
      on: 'visitor', command: 'for do in add/tea add/bread add/milk basket; do curl -s -c /tmp/jar -b /tmp/jar http://shop.example/anna/$do; done', fresh: true,
      shows: /^tea in the basket on (web\d)\nbread in the basket on (?!\1)(web\d)\nmilk in the basket on (?!\1|\2)web\d\ntea in the basket on \1$/m,
      after({text}) {
        const on = [...text.matchAll(/on (web\d)/g)].map(found => found[1]);
        return on.length === 4 ? {text: `In your run, ${on[0]} got the tea, ${on[1]} the bread and ${on[2]} the milk. The last request went to ${on[3]}.`} : {};
      },
    },
  },
  fix: {
    scene: basketShop({file: cookies(['a', 'b', '']), shoppers: true}), said,
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: ['curl -si http://shop.example/ben/add/tea', 'ls /srv'],
    file: {},
    async check({visitors, wrong}) {
      const {enough, silent, lost, only, missing} = await shopping({visitors});
      if (!enough || silent) return DOWN;
      if (lost) return wrong ? '<p>Some visitors still lose their basket. Compare the ends of the three lines that begin with <code>server</code>. Each server needs a value of its own.</p>'
        : '<p>Some visitors still lose their basket. The balancer did not bring them back to the server that has it. What does it need to know a server by its cookie? Look at step 3 again.</p>';
      if (only) return `<p>No basket gets lost now, but all these visitors went to ${only}. The other two servers have to work too.</p>`;
      if (missing.length) return `<p>No basket gets lost now, but no visitor went to ${missing.join(' or ')}. All three servers have to work.</p>`;
      return null;
    },
    answer: '<p>The line of web3 gives no value for the cookie, so the cookie that comes with the answers of web3 is empty, and the balancer cannot bring its visitors back. Add a value that no other server has:</p><pre class="code-block">  server web3 web3:80 cookie c</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'Now each server has a value of its own, so the cookie brings every visitor back to the server that has the basket.',
  },
});
