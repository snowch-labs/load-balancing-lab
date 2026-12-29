// 12.1 End HTTPS at the balancer. The visitors ask for /orders/17 by HTTPS all the time, and tcpdump shows one request on its way
// to a web server. `greater 120` leaves out packets without a request, also those of the health checks.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { certificates, crtOf, visitorsFile, visitorsCome, said } from './shared.mjs';

const file = crt => shop().replace('bind :80', `bind :443 ssl crt ${crt}`), come = visitorsCome('https://shop.example/orders/17');
const both = [['lb', 'shop.crt', ['shop.crt']], ['lb', 'shop.key', ['shop.key']]];
const get = 'curl -sS --cacert /etc/lab/ca.crt https://shop.example/orders/17';

mountLesson({
  right: 'C',
  example: {
    scene: {files: {...visitorsFile, 'lb:/etc/haproxy/haproxy.cfg': file('/etc/lab/shop.pem')}, visitors: null, after: [come],
      setup: certificates({shop: {}}, [...both, ['lb', 'shop.pem', ['shop.crt', 'shop.key']]])},
    said,
    hosts: ['lb', 'visitor', 'web1'],
    chips: [get, "tcpdump -qtnAi eth0 -c 4 'port 443 and greater 120' 2>/dev/null", 'ls -l /etc/lab', 'cat /etc/lab/shop.crt'],
    run: {on: 'lb', command: "tcpdump -qtnAi eth1 -c 1 'dst port 80 and greater 120' 2>/dev/null", shows: /GET \/orders\/17 HTTP/},
  },
  fix: {
    scene: {files: {...visitorsFile, 'lb:/etc/haproxy/haproxy.cfg': file('/etc/lab/shop.crt')}, visitors: null, after: [come],
      setup: certificates({shop: {}}, both)},
    said,
    hosts: ['lb', 'visitor'],
    chips: ['ls -l /etc/lab', 'cat /etc/lab/shop.crt', get],
    file: {},
    async check({on, visitors, text, wrong}) {
      if ((await on('lb', 'pidof haproxy')).code) {
        const crt = crtOf(text);
        const has = crt ? (await on('lb', `cat '${crt}' '${crt}.key'`)).text : '';
        if (!crt) return '<p>The balancer does not run. Its <code>bind</code> line must name a file after <code>crt</code>. Compare it with the line in step 3.</p>';
        if (!/BEGIN CERTIFICATE/.test(has)) return '<p>The balancer does not run. The file that <code>crt</code> names has no certificate in it, or does not exist. Look with <code>ls</code> on lb.</p>';
        if (!/PRIVATE KEY/.test(has)) return wrong ? '<p>The balancer does not run. The file that <code>crt</code> names must hold two things, and it holds only one. Look at the end of step 3.</p>'
          : '<p>The balancer does not run. It says that it finds no private key. Which file did it read, and what is in that file?</p>';
        return '<p>The balancer does not run yet. Choose <strong>Reload</strong>, and read what it says.</p>';
      }
      const list = (await visitors(6, 40000)).slice(1);
      if (list.length > 2 && list.every(v => v.code === '200')) return null;
      return /^\s*bind\s+\S*:443\b.*\bssl\b/m.test(text) ? '<p>The balancer runs, but some visitors get no page. Look at the visitors below the file, and choose <strong>Check</strong> once more.</p>'
        : '<p>The balancer runs, but visitors cannot reach it by HTTPS. The <code>bind</code> line needs port 443 and the word <code>ssl</code>.</p>';
    },
    answer: '<p>The file that <code>crt</code> names holds only the certificate. Put the certificate and the key into one file, on lb:</p><pre class="code-block">cd /etc/lab\ncat shop.crt shop.key &gt; shop.pem</pre><p>Then name that file in the balancer\'s file:</p><pre class="code-block">  bind :443 ssl crt /etc/lab/shop.pem</pre><p>Choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The balancer has the certificate and its private key now, so it can decrypt what visitors send. Every visitor gets a page by HTTPS.',
  },
});
