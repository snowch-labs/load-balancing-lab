// 19.2 A Service by hand. An nftables rule on lb sends connections to 10.0.9.1, which no host has, to the three web servers.
// In the part to fix, nginx on web2 listens at port 8080, and the rule says 80.
import { mountLesson } from '../../lesson.mjs';
import { web } from '../../configs.mjs';
import { PATH, rules, file, service, next, good } from './shared.mjs';

mountLesson({
  right: 'C',
  example: {
    scene: {balancer: false, files: {['lb:' + PATH]: rules()}, setup: service, visitors: {to: '10.0.9.1'}},
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: ['ping -c 2 10.0.9.1', 'curl -s http://10.0.9.1/', 'nft list ruleset', 'ip addr', 'ss -ltn'],
    run: {on: 'visitor', command: 'ping -c 2 10.0.9.1', shows: /Net Unreachable[\s\S]* 0 received/},
  },
  fix: {
    scene: {balancer: false, files: {['lb:' + PATH]: rules(), 'web2:/etc/nginx/nginx.conf': web().replace('listen 80', 'listen 8080')},
      setup: [['web2', 'nginx -s reload'], ...service], visitors: {to: '10.0.9.1'}},
    hosts: ['web1', 'web2', 'web3', 'lb', 'visitor'],
    chips: ['ss -ltn', 'curl -s http://10.0.9.1/', 'nft list ruleset'],
    file,
    async check({visitors, wrong}) {
      const list = await next(visitors), seen = new Set(list.map(v => v.server));
      if (good(list) && seen.size === 3) return null;
      if (good(list)) return '<p>Every visitor gets a page, but not all three servers answer. Each of the numbers 0, 1 and 2 needs its own server.</p>';
      if (list.every(v => v.code !== '200')) return '<p>No visitor gets a page now. Look at the address and port at the beginning of the rule, and at each port in the map, or choose <strong>Reset</strong>.</p>';
      return wrong ? '<p>Look at the row of visitors: which server never answers? Run <code>ss</code> with <code>-ltn</code> on that server. Is its port the same as in the map?</p>'
        : '<p>Some visitors still get no page. Which port does each server listen at, and which one does the map name for it?</p>';
    },
    answer: '<p>The program on web2 listens at port 8080. The line of web2 in the map should be:</p><pre class="code-block">      1 : 10.0.2.12 . 8080,</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'All three servers answer. The visitors still ask 10.0.9.1, port 80, and need not know that one program listens at another port.',
  },
});
