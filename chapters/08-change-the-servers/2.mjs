// 8.2 A new version for a few visitors. Round robin with weights is exact: between two visitors of web3 come 20 others.
import { mountLesson } from '../../lesson.mjs';
import { shop, web } from '../../configs.mjs';
import { tell } from './shared.mjs';

const cfg = shop({web1: 'check weight 100', web2: 'check weight 100', web3: 'check weight 100'});
const weights = 'echo "show stat" | socat stdio /run/haproxy.sock | grep ,web | cut -d, -f2,19';
const onWeb3 = list => list.map((v, i) => v.server === 'web3' ? i : -1).filter(i => i >= 0);

mountLesson({
  right: 'C',
  example: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': cfg, 'web3:/etc/nginx/nginx.conf': web({page: 'the new shop, from $hostname\\n'})},
      setup: [['web3', 'nginx -s reload']], after: [['lb', tell('set server servers/web3 weight 0%')]], visitors: {gap: 0.1}},
    hosts: ['lb', 'visitor'],
    chips: [tell('set server servers/web3 weight 50%'), tell('set server servers/web3 weight 0%'), weights, 'curl -s http://shop.example/'],
    run: {
      on: 'lb', command: tell('set server servers/web3 weight 10%'), note: 'web3 has 10 % of its weight now.', limit: 100000, fresh: true,
      until: list => onWeb3(list).length >= 2,
      after({list}) {
        const [first, second] = onWeb3(list), between = second - first - 1;
        if (!(second > 0)) return {odd: 'This run was unusual: web3 did not get two visitors. Choose Run to see it again.'};
        return {text: `In your run, ${between} visitors went to web1 or web2 between the two who went to web3.`,
          odd: between < 18 || between > 22 ? 'This run was unusual. Choose Run to see it again.' : ''};
      },
    },
  },
  fix: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': cfg, 'web1:/etc/nginx/nginx.conf': web({page: 'the new shop has a fault, on $hostname\\n', status: 500})},
      setup: [['web1', 'nginx -s reload']], after: [['lb', tell('set server servers/web1 weight 50%')]]},
    hosts: ['lb', 'web1', 'visitor'],
    chips: [weights, 'curl -s http://10.0.2.11/', 'curl -s http://shop.example/'],
    async check({on, stat, visitors, wrong}) {
      const state = await stat('servers'), weight = await stat('servers', {field: 'weight'});
      if (!state.web2 || !state.web3) return '<p>The balancer no longer answers, or a server is not in its list. Choose <strong>Reset</strong>, and change only a weight.</p>';
      if (!(await on('web1', 'pgrep nginx')).text.trim()) return '<p>The web server on web1 is off, but it should go on running. Start it again with <code>nginx</code> on web1, and let the balancer keep the visitors away.</p>';
      const list = (await visitors(9, 40000)).slice(1), out = !state.web1 || weight.web1 === '0' || /DRAIN|MAINT/.test(state.web1);
      if (!out) return wrong ? '<p>web1 still has a weight above 0. Which percentage in step 3 sends nobody to a server?</p>' : '<p>web1 still gets some of the visitors. What does its weight have to be, so that nobody goes there?</p>';
      if (list.some(v => v.code !== '200')) return '<p>Some visitors still got an error. Choose <strong>Check</strong> once more.</p>';
      return ['web2', 'web3'].every(name => list.some(v => v.server === name)) ? null : '<p>Nobody goes to web1 now, but web2 and web3 should both get visitors. Put their weights back to 100 %.</p>';
    },
    answer: `<p>Give web1 none of its weight, on lb:</p><pre class="code-block">${tell('set server servers/web1 weight 0%')}</pre>`,
    passed: 'Nobody gets the new version any more, and web1 still runs. Only a few visitors met the fault, because web1 had a small weight.',
  },
});
