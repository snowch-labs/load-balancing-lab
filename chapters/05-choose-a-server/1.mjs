// 5.1 Weights. No row of visitors in the example: they would take turns with the ten of the command, and the numbers would differ.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { show, threeServers } from './shared.mjs';

const ten = "curl -s 'http://shop.example/?[1-10]' | sort | uniq -c";

mountLesson({
  right: 'B',
  example: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': shop({web1: 'check weight 3', web2: 'check weight 1', web3: 'check weight 1'})}, visitors: false},
    hosts: ['visitor', 'lb'],
    chips: [ten, 'echo "set weight servers/web1 1" | socat stdio /run/haproxy.sock', show(19)],
    run: {on: 'visitor', command: ten, shows: /6 hello from web1\s+2 hello from web2\s+2 hello from web3/},
  },
  fix: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': shop({web1: 'check weight 1', web2: 'check weight 1', web3: 'check weight 2'})}},
    hosts: ['visitor', 'lb'],
    chips: [ten, show(19)],
    file: {},
    async check(tools) {
      const hint = await threeServers(tools);
      if (hint) return hint;
      const {web1, web2, web3} = Object.fromEntries(Object.entries(await tools.stat('servers', {field: 'weight'})).map(([name, value]) => [name, +value]));
      if (!web1 || !web2 || !web3) return '<p>A server with the weight 0 gets no visitors. All three have to help.</p>';
      if (web1 === web2 && web2 === web3) return '<p>All three have the same share now, so web3 still gets as many visitors as a large server. It should get half as many.</p>';
      if (web1 !== web2) return '<p>web1 and web2 are equally large, but their weights differ. Give both the same weight.</p>';
      if (web3 > web1) return '<p>web3 still has the largest weight, so it still gets the most visitors. Which servers can do more?</p>';
      if (web1 !== 2 * web3) return `<p>The large servers now get more than web3, but not twice as much. For each ${web3 === 1 ? 'visitor' : web3 + ' visitors'} to web3, web1 gets ${web1}.</p>`;
      const list = await tools.visitors(15, 40000), got = name => list.filter(one => one.server === name).length;
      return list.length === 15 && got('web3') >= 2 && got('web3') <= 4 && got('web1') >= 5 && got('web2') >= 5 ? null
        : '<p>The weights are right, but the visitors do not follow them. Does the file still say that the balancer takes the servers in turn, with <code>roundrobin</code>?</p>';
    },
    answer: '<p>web3 has the largest weight, and it is the smallest server. The three lines should be:</p><pre class="code-block">  server web1 10.0.2.11:80 check weight 2\n  server web2 10.0.2.12:80 check weight 2\n  server web3 10.0.2.13:80 check weight 1</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'Of every five visitors, web1 and web2 now get two each, and web3 gets one.',
  },
});
