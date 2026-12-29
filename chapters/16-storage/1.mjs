// 16.1 A signed request. nginx sends the address of proxy_pass as Host unless it is told otherwise, so the store works out
// another signature than the visitor. In the fix HAProxy, which leaves Host alone, has a line that changes it.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { store, curl, nginx } from './shared.mjs';

const s3 = store('web1', {'/pictures/cup.txt': 'a blue cup\n'}), ask = `${curl} http://shop.example/pictures/cup.txt`;
const balancer = shop({}, {frontend: ['http-request set-header Host files.inside']})
  // The small store needs some seconds on a slow phone.
  .replace('timeout client 10s', 'timeout client 40s').replace('timeout server 5s', 'timeout server 40s')
  .replace(/\nbackend servers[^]*$/, '\nbackend servers\n  server web1 10.0.2.11:9000 check\n');

mountLesson({
  right: 'B',
  example: {
    scene: {balancer: false, visitors: false, setup: [s3.start, ['lb', 'nginx']], files: {...s3.files, 'lb:/etc/nginx/nginx.conf': nginx(`  server {
    listen 80;
    location / {
      proxy_pass http://10.0.2.11:9000;
    }
  }
`)}, ready: ['lb', 'curl -s http://10.0.2.11:9000/']},
    hosts: ['visitor', 'lb', 'web1'],
    chips: [ask, 'cat /etc/nginx/nginx.conf', 'cat /etc/lab/s3'],
    run: {on: 'visitor', command: ask, shows: /SignatureDoesNotMatch[^]*host:10\.0\.2\.11:9000/},
  },
  fix: {
    scene: {visitors: false, setup: [s3.start], files: {...s3.files, 'lb:/etc/haproxy/haproxy.cfg': balancer}, ready: ['lb', 'curl -s http://10.0.1.1/']},
    hosts: ['visitor', 'lb', 'web1'],
    chips: [ask, 'cat /etc/lab/s3'],
    file: {},
    async check({on, wrong}) {
      const {text} = await on('visitor', `${ask} -m 40`);
      if (/a blue cup/.test(text)) {
        const bad = (await on('visitor', `${ask.replace(/--user \S+/, '--user shop:wrong')} -m 40`)).text;
        return /SignatureDoesNotMatch/.test(bad) ? null : '<p>The visitor gets the file, but now the store takes a wrong key too. Choose <strong>Reset</strong>, and change only the balancer\'s file.</p>';
      }
      if (/SignatureDoesNotMatch/.test(text)) return wrong ? '<p>Which line of the balancer\'s file works on the header <code>Host</code>? Think of what the visitor signed.</p>'
        : `<p>The store still works out another signature. It received the name <code>${/host:([^\s<]*)/.exec(text)?.[1] || '(none)'}</code>. Which name did the visitor sign?</p>`;
      if (/<h1>50[23]/.test(text)) return '<p>The balancer does not reach the store. It is web1, at address 10.0.2.11 and port 9000.</p>';
      return '<p>The visitor does not get the file. Run the visitor\'s command under <strong>Terminals</strong>, and read what comes back.</p>';
    },
    answer: '<p>The visitor signed the name <code>shop.example</code>, and this line puts another name in its place:</p><pre class="code-block">  http-request set-header Host files.inside</pre><p>Take the line out. Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The name now arrives as the visitor signed it, so the store works out the same signature and gives the file. A wrong key is still refused.',
  },
});
