// The task of chapter 12: an expired certificate, and behind it a redirect loop. The balancer speaks plain HTTP to the web servers, and
// does not tell them that the visitor used HTTPS, so they send each visitor to the address that the visitor asked for already.
import { mountTask } from '../../lesson.mjs';
import { shop, web } from '../../configs.mjs';
import { certificates, visitorsFile, visitorsCome, said } from './shared.mjs';

const nginx = web({extra: '    if ($http_x_forwarded_proto != https) { return 301 https://$host$request_uri; }\n'}), servers = ['web1', 'web2', 'web3'];
const get = 'curl -sSL --max-redirs 5 --cacert /etc/lab/ca.crt https://shop.example/ 2>&1 | tail -n 1';

mountTask({
  fix: {
    scene: {files: {...visitorsFile, 'lb:/etc/haproxy/haproxy.cfg': shop().replace('bind :80', 'bind :443 ssl crt /etc/lab/site.pem'), ...Object.fromEntries(servers.map(name => [`${name}:/etc/nginx/nginx.conf`, nginx]))},
      setup: [...certificates({site: {days: -1}, valid: {}}, [['lb', 'site.pem', ['site.crt', 'site.key']], ['lb', 'valid.crt', ['valid.crt']], ['lb', 'valid.key', ['valid.key']]]), ...servers.map(name => [name, 'nginx -s reload'])],
      visitors: null, after: [visitorsCome('https://shop.example/')]},
    said,
    hosts: ['lb', 'visitor', 'web1'],
    chips: ['ls -l /etc/lab', 'openssl x509 -noout -enddate -in /etc/lab/site.pem', get, 'tail -n 3 /var/log/nginx/access.log'],
    file: {},
    async check({on, visitors, text, wrong}) {
      if ((await on('lb', 'pidof haproxy')).code) return '<p>The balancer does not run. Choose <strong>Reload</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
      const list = (await visitors(6, 45000)).slice(1), last = list.at(-1)?.server;
      if (list.length > 2 && list.every(v => v.code === '200')) return null;
      if (last === 'certificate') return wrong ? '<p>The visitors refuse the certificate. Look on lb until when it is valid. Make one file from the valid certificate and its key, and let the balancer read it.</p>'
        : '<p>The first fault is still there: the visitors refuse the certificate. Why would they?</p>';
      if (last === 'redirects') return /X-Forwarded-Proto/i.test(text) ? '<p>The certificate is good. The visitors are still sent round in a circle. Compare the header in your file with the one that the web servers look for, letter by letter.</p>'
        : '<p>The certificate is good now. Next, the web servers send every visitor to the <code>https</code> address, again and again. What should the balancer tell them with each request?</p>';
      if (last === 'https') return '<p>The visitors cannot use HTTPS on port 443. The <code>bind</code> line needs <code>ssl</code>, and <code>crt</code> with a file.</p>';
      return '<p>Some visitors still get no page. Look at the newest visitor below the file, and choose <strong>Check</strong> once more.</p>';
    },
    answer: '<p>The certificate in <code>site.pem</code> has expired. Put the valid one and its key into that file, on lb:</p><pre class="code-block">cd /etc/lab\ncat valid.crt valid.key &gt; site.pem</pre><p>The web servers get plain HTTP from the balancer, so it must tell them that the visitor came by HTTPS. Add this line below <code>bind</code> in the balancer\'s file:</p><pre class="code-block">  http-request set-header X-Forwarded-Proto https</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The certificate is valid, and the balancer tells the web servers that the visitor came by HTTPS. They no longer redirect anyone, and every visitor gets a page.',
  },
  question: {
    accept: /^strict-sni$/,
    replies: [[/^(no-)?(crt|crt-list|ca-file|ssl)$/, '<p>That one names files or turns HTTPS on. Look for the option that says what happens when no certificate matches the name.</p>'],
      [/sni/, '<p>You are close. The whole option is one word with a hyphen in it. Search section 5.1 for the letters SNI.</p>']],
    other: '<p>Not that one. The name that a visitor asks for is called SNI. Search section 5.1 for those letters.</p>',
    answer: '<p>The word is <code>strict-sni</code>. With it, HAProxy goes on only when the name that the visitor asks for matches a certificate.</p>',
    right: '<strong>Right.</strong> With <code>strict-sni</code>, HAProxy goes on only when the name that the visitor asks for matches one of its certificates. The default certificate is not used.',
  },
});
