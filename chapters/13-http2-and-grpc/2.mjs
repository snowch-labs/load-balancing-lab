// 13.2 Share the requests, not the connections. nginx listens on port 80 only, so the balancer asks in HTTP/1.1.
import { mountLesson } from '../../lesson.mjs';
import { certificate, head, nginx, onWeb, servers, six } from './shared.mjs';

const web = onWeb(nginx({page: 'hello from $hostname ($server_protocol)\\n'}));
const ask = (address = 'https://shop.example') => `curl -sk -w '  visitor: HTTP/%{http_version}, opened: %{num_connects}\\n' ${address}/[1-6]`;
const file = (app = '') => `${head()}
frontend shop
  bind :443 ssl crt /etc/lab/shop.pem alpn h2,http/1.1
  default_backend servers
${app}
backend servers
  balance roundrobin
${servers()}`;

mountLesson({
  right: 'C',
  example: {
    scene: {files: {...web, 'lb:/etc/haproxy/haproxy.cfg': file()}, setup: certificate, visitors: false},
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: [ask(), 'curl -skv https://shop.example/', 'curl -sk --http1.1 https://shop.example/'],
    run: {
      on: 'visitor', command: ask(), shows: /^(?:hello from web\d \(HTTP\/1\.1\)\n  visitor: HTTP\/2, opened: [01]\n){6}$/,
      after({text}) {
        const count = name => text.split(`from ${name} `).length - 1, opened = [...text.matchAll(/opened: (\d)/g)].reduce((sum, m) => sum + +m[1], 0);
        return ['web1', 'web2', 'web3'].every(name => count(name) === 2) && opened === 1 ? {} : {odd: 'This run was unusual: the requests were not shared evenly on one connection. Choose Run to see it again.'};
      },
    },
  },
  fix: {
    scene: {files: {...web, 'lb:/etc/haproxy/haproxy.cfg': file(`
frontend app
  bind :8443 ssl crt /etc/lab/shop.pem
  default_backend servers
`)}, setup: certificate, visitors: false},
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: [ask('https://shop.example:8443'), 'curl -skv https://shop.example:8443/'],
    file: {},
    async check({on, wrong}) {
      const app = await six(on, 'https://shop.example:8443');
      if (!app.all) return '<p>The app did not get all six pages from port 8443. Compare your file with the one you began with, or choose <strong>Undo all changes</strong>.</p>';
      if (app.version !== '2') return `<p>The app gets its pages, but in HTTP/${app.version}. The balancer has not offered HTTP/2 on port 8443.</p>` +
        (wrong ? '<p>Compare the two lines that begin with <code>bind</code>. What does the one for port 443 have that the other does not?</p>' : '');
      if (app.different < 3) return '<p>The app uses HTTP/2, but its requests do not reach all three servers. The balancer should read them and take all three in turn.</p>';
      if (!(await six(on, 'https://shop.example:8443', '--http1.1')).all) return '<p>The app uses HTTP/2, but a phone that knows only HTTP/1.1 gets no page on port 8443. Offer both versions.</p>';
      const shop = await six(on, 'https://shop.example');
      return shop.all && shop.version === '2' ? null : '<p>The app works, but port 443 no longer answers in HTTP/2 as it did before. Put its lines back.</p>';
    },
    answer: '<p>The line for port 8443 does not offer HTTP/2. It should be:</p><pre class="code-block">  bind :8443 ssl crt /etc/lab/shop.pem alpn h2,http/1.1</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The app sends its six requests on one HTTP/2 connection, and the balancer shares them between the three servers. Older phones still get their pages in HTTP/1.1.',
  },
});
document.querySelector('[data-fix-terminals]').open = true;
