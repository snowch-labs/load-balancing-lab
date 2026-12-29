// 14.3 Keep the memory elsewhere. The baskets are in Redis on inside. In the example web1 answered Anna, and stopped before the
// learner runs the command. In the fix web3 still keeps baskets in its own files: two of three visitors meet it, and lose theirs.
import { mountLesson } from '../../lesson.mjs';
import { basketShop, shopping, said, DOWN } from './shared.mjs';

mountLesson({
  right: 'B',
  example: {
    scene: basketShop({redis: true,
      after: [['lb', 'until curl -sf http://10.0.2.11/anna/add/tea; do sleep 0.2; done; curl -s http://10.0.2.11/anna/add/bread'], ['web1', 'pkill socat']],
      ready: ['lb', 'echo "show stat" | socat stdio /run/haproxy.sock | grep -q "^servers,web1,.*,DOWN,"']}),
    hosts: ['inside', 'web2', 'web3', 'visitor', 'lb'],
    chips: ["redis-cli keys '*'", 'redis-cli lrange anna 0 -1', 'curl -s http://shop.example/anna/basket', 'cat /etc/lab/shop.conf', 'cat /etc/lab/shop'],
    run: {
      on: 'visitor', command: 'curl -s http://shop.example/anna/basket',
      shows: /^tea bread in the basket on web[23]$/m,
      after({text}) { const on = /on (web\d)/.exec(text); return on ? {text: `In your run, ${on[1]} answered.`} : {}; },
    },
  },
  fix: {
    scene: basketShop({redis: true, baskets: {web3: 'files'}, shoppers: true}), said,
    hosts: ['web1', 'web2', 'web3', 'inside', 'visitor', 'lb'],
    chips: ['cat /etc/lab/shop.conf', 'ls /srv', "redis-cli keys '*'"],
    async check({visitors, on, stat, wrong}) {
      const {enough, silent, lost} = await shopping({visitors});
      if (!enough || silent) return DOWN;
      if (lost) {
        const kept = await Promise.all(['web1', 'web2', 'web3'].map(async web => (await on(web, 'cat /etc/lab/shop.conf')).text.trim()));
        if (new Set(kept).size === 1) return '<p>The three servers have the same setting now, but baskets still get lost. Do they all send them to Redis on inside? Look at step 3 again.</p>';
        return wrong ? '<p>Some visitors still lose their basket. Run <code>cat</code> on web1, web2 and web3, as in the first button, and compare what it prints.</p>'
          : '<p>Some visitors still lose their basket. One server puts baskets where the others cannot see them. Which file says where a server keeps them?</p>';
      }
      const now = await stat('servers'), off = ['web1', 'web2', 'web3'].filter(web => !now[web]?.startsWith('UP'));
      if (off.length) return `<p>No basket gets lost now, but the balancer does not use ${off.join(' and ')}. All three servers have to work. If you are not sure what changed, choose <strong>Reset</strong>.</p>`;
      return null;
    },
    answer: '<p>On web3, the file <code>/etc/lab/shop.conf</code> says that baskets stay in its own files. Run this on web3:</p><pre class="code-block code-form">echo baskets=10.0.2.50 > /etc/lab/shop.conf</pre><p>Then choose <strong>Check</strong>.</p>',
    passed: 'All three servers now keep the baskets in Redis, so each visitor can put things in a basket on one server and pay on another.',
  },
});
