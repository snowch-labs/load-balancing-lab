// 13.1 Many requests, one connection. The balancer passes on HTTPS bytes, so nginx itself ends the encryption and says which
// request on which connection it answers. The fix opens the encryption on lb and encrypts again with HTTP/2 to the servers,
// because only then do the same lines work in both modes (`proto h2` is refused in TCP mode). The servers have no `check`: on a slow
// phone the checks over TLS ran out of time, and the balancer took all three servers out.
import { mountLesson } from '../../lesson.mjs';
import { certificate, head, nginx, onWeb, servers, six } from './shared.mjs';

const web = onWeb(nginx({secure: true, page: '$hostname: request $connection_requests, connection $connection\\n'}));
const ask = 'curl -skZ https://shop.example/[1-6]';
const file = (mode, bind, end) => `${head(mode)}
frontend shop
  bind :443${bind}
  default_backend servers

backend servers
  balance roundrobin
${servers(443, end)}`;

mountLesson({
  right: 'B',
  example: {
    scene: {files: {...web, 'lb:/etc/haproxy/haproxy.cfg': file('tcp', '', '')}, setup: certificate, visitors: false},
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: [ask, 'curl -skZ --http1.1 https://shop.example/[1-6]'],
    run: {
      on: 'visitor', command: ask, shows: /^(web\d): request.*\n(?:\1: request.*\n){5}$/,
      after({text}) {
        const name = /^(web\d):/m.exec(text)?.[1];
        return name ? {text: `In your run, ${name} answered.`} : {};
      },
    },
  },
  fix: {
    scene: {files: {...web, 'lb:/etc/haproxy/haproxy.cfg': file('tcp', ' ssl crt /etc/lab/shop.pem alpn h2,http/1.1', 'ssl verify none alpn h2')}, setup: certificate, visitors: false},
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: [ask],
    file: {},
    async check({on, wrong}) {
      const got = await six(on, 'https://shop.example');
      if (!got.all) return '<p>The visitor did not get all six pages. Compare your file with the one you began with, or choose <strong>Undo all changes</strong>.</p>';
      if (got.different === 1) return `<p>All six requests still went to ${got.names[0]}: the balancer chose a server once, for the connection.</p>` +
        (wrong ? '<p>One line near the top says whether the balancer passes on bytes or reads requests.</p>' : '<p>What does it have to do before it can choose for each request?</p>');
      if (got.version !== '2') return '<p>The requests are shared now, but this visitor used HTTP/1.1. Keep HTTP/2 in the list of versions on the line that begins with <code>bind</code>.</p>';
      if (got.different < 3) return '<p>The requests are shared, but not between all three servers. Put the line of the missing server back.</p>';
      return null;
    },
    answer: '<p>The balancer has the key, but it still passes on bytes. In <code>defaults</code>, the line should be:</p><pre class="code-block">  mode http</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The visitor still has one HTTP/2 connection, and each server answers two of its six requests.',
  },
});
document.querySelector('[data-fix-terminals]').open = true;
