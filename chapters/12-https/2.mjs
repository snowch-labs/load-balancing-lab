// 12.2 Pass it through unopened. The web servers hold the keys, and HAProxy chooses by the name in the visitor's first message.
// The fault to fix, a rule on the Host header in TCP mode, passes HAProxy's own test without a word, and never matches.
import { mountLesson } from '../../lesson.mjs';
import { web } from '../../configs.mjs';
import { certificates, visitorsFile, visitorsCome, said } from './shared.mjs';

const nginx = web({extra: `    listen 443 ssl;
    ssl_certificate /etc/lab/site.pem;
    ssl_certificate_key /etc/lab/site.pem;
`});
const servers = ['web1', 'web2', 'web3'], line = name => `  server ${name} 10.0.2.1${name.slice(3)}:443 check\n`;
// other: the second site, its rule, and its server; the shop has the other two.
const file = (other, rule, own) => `global
  stats socket /run/haproxy.sock level admin
  maxconn 200

defaults
  mode tcp
  timeout connect 2s
  timeout client 10s
  timeout server 5s

frontend https
  bind :443
  tcp-request inspect-delay 5s
  tcp-request content accept if { req.ssl_hello_type 1 }
  use_backend ${other} if { ${rule} -i ${other}.example }
  default_backend shop

backend shop
  balance roundrobin
${servers.filter(name => name !== own).map(line).join('')}
backend ${other}
${line(own)}`;
const scene = (other, rule, own, urls) => ({
  files: {...visitorsFile, 'lb:/etc/haproxy/haproxy.cfg': file(other, rule, own), 'dns:/etc/lab/dns.conf': 'no-resolv\nno-hosts\naddress=/example/10.0.1.1\n',
    ...Object.fromEntries(servers.map(name => [`${name}:/etc/nginx/nginx.conf`, nginx]))},
  setup: [...certificates({shop: {}, [other]: {name: `${other}.example`}}, servers.map(name => [name, 'site.pem', name === own ? [`${other}.crt`, `${other}.key`] : ['shop.crt', 'shop.key']])),
    ['dns', 'dnsmasq -C /etc/lab/dns.conf'], ...servers.map(name => [name, 'nginx -s reload'])],
  visitors: null, after: [visitorsCome(...urls)],
});
const get = url => `curl -sS --cacert /etc/lab/ca.crt ${url} 2>&1 | head -n 1`;

mountLesson({
  right: 'B',
  example: {
    scene: scene('pay', 'req.ssl_sni', 'web3', ['https://pay.example/orders/17']),
    said,
    hosts: ['visitor', 'lb', 'web1', 'web3'],
    chips: [get('https://pay.example/orders/17'), get('https://shop.example/'), 'tail -n 3 /var/log/nginx/access.log'],
    run: {on: 'lb', command: "tcpdump -i eth0 -c 1 -w - 'dst port 443 and greater 500' 2>/dev/null | strings -n 8", shows: /pay\.example/},
  },
  fix: {
    scene: scene('help', 'req.hdr(host)', 'web1', ['https://shop.example/', 'https://help.example/']),
    said,
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: [get('https://help.example/'), get('https://shop.example/')],
    file: {},
    async check({on, visitors, text, wrong}) {
      if ((await on('lb', 'pidof haproxy')).code) return '<p>The balancer does not run. Choose <strong>Reload</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
      // The first two may have come before the reload.
      const list = (await visitors(10, 45000)).slice(2), good = list.filter(v => v.code === '200');
      if (list.length >= 6 && good.length === list.length && good.some(v => v.server === 'web1') && good.some(v => v.server !== 'web1')) return null;
      const lines = text.replace(/#.*/g, '');
      if (/^\s*mode\s+http\b/m.test(lines)) return '<p>In the mode <code>http</code> the balancer would have to read requests, and it has no key. It must stay in the mode <code>tcp</code>.</p>';
      if (!/inspect-delay/.test(lines) || !/req\.ssl_hello_type/.test(lines)) return '<p>The balancer has to wait for the first message before it can read the name. Put both <code>tcp-request</code> lines back.</p>';
      if (/hdr\w*\(/.test(lines)) return wrong ? '<p>Look at the line that begins with <code>use_backend</code>. It reads the header <code>host</code>, which is encrypted here. Where else does the name stand?</p>'
        : '<p>Visitors for the help desk still go to the shop. Which line chooses the servers, and can the balancer read what that line asks for?</p>';
      if (!good.length) return '<p>No visitor gets a page now. Choose <strong>Reset</strong>, and change only the line that chooses the servers.</p>';
      return '<p>Some visitors still get an error, or a page from the wrong server. Check the name and the backend in the <code>use_backend</code> line.</p>';
    },
    answer: '<p>The rule reads the header <code>host</code>. That header is encrypted, so the rule never matches. The name also stands in the visitor\'s first message, which is not encrypted:</p><pre class="code-block">  use_backend help if { req.ssl_sni -i help.example }</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The balancer now reads the name in the first message. It sends visitors for the help desk to web1, and the others to web2 and web3, and it still has no key.',
  },
});
