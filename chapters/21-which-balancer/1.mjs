// 21.1 The same job in nginx. The usual visitors would take turns with the six requests, so the example has none. In the fix every
// server listens on 8080: with only one wrong port nobody would see an error, because nginx tries the next server.
import { mountLesson } from '../../lesson.mjs';
import { web } from '../../configs.mjs';
import { balancer, NGINX, LOG, DOWN, listed } from './shared.mjs';

const moved = web().replace('listen 80;', 'listen 8080;'), WEBS = ['web1', 'web2', 'web3'];

mountLesson({
  right: 'B',
  example: {
    scene: {files: {[`lb:${NGINX}`]: balancer()}, setup: [['lb', 'nginx']], balancer: false, visitors: false},
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: ['curl -s http://shop.example/', `cat ${NGINX}`, 'ss -ltn'],
    run: {
      on: 'visitor', command: 'for i in 1 2 3 4 5 6; do curl -s http://shop.example/; done', fresh: true,
      shows: /hello from web1\s+hello from web2\s+hello from web3\s+hello from web1\s+hello from web2\s+hello from web3/,
    },
  },
  fix: {
    scene: {
      files: {[`lb:${NGINX}`]: balancer(), ...Object.fromEntries(WEBS.map(name => [`${name}:${NGINX}`, moved]))},
      setup: [...WEBS.map(name => [name, 'nginx -s stop; sleep 0.3; nginx']), ['lb', 'nginx']], balancer: false,
    },
    hosts: ['lb', 'web1', 'web2', 'web3', 'visitor'],
    chips: [LOG, 'ss -ltn', 'curl -s http://shop.example/'],
    file: {path: NGINX, name: 'balancer'},
    async check({on, visitors, text}) {
      const ports = (await Promise.all(WEBS.map(name => on(name, 'ss -ltnH')))).filter(({text}) => !/:8080\s/.test(text));
      if (ports.length) return '<p>A web server no longer listens on its new port. Choose <strong>Reset</strong>, and change only the balancer\'s file.</p>';
      const list = (await visitors(10, 30000)).slice(1);
      if (!list.length || list.every(v => v.code === '000')) return DOWN;
      if (list.every(v => v.code === '502')) return '<p>Visitors still get 502, so nginx reaches none of the servers. Which address and port does it try? Its messages on lb say it. Where do the servers listen? Run <code>ss</code> with the options <code>-ltn</code> on web1.</p>';
      if (list.some(v => v.code !== '200')) return '<p>Some visitors still get an error. Choose <strong>Check</strong> once more.</p>';
      const silent = WEBS.filter(name => !list.some(v => v.server === name));
      if (!silent.length) return null;
      return listed(text).length < 3 ? '<p>Visitors get pages, but the list no longer has all three servers. Put the missing line back.</p>'
        : `<p>Visitors get pages, but none from ${silent.join(' or ')}. nginx still tries a port there where nothing listens, and then takes another server. Look at each line of the list.</p>`;
    },
    answer: '<p>The servers listen on port 8080 now, and nginx still tries port 80. The three lines of the list should be:</p><pre class="code-block">    server 10.0.2.11:8080;\n    server 10.0.2.12:8080;\n    server 10.0.2.13:8080;</pre><p>The line <code>listen</code> stays as it is: visitors still come to port 80. Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'nginx now asks the servers on the port where they listen, and all three get visitors.',
  },
});
