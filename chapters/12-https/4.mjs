// 12.4 A new certificate. The guest's clock starts at the time of its saved state, so the expired certificate is one that ended a day
// before that (days: -1), and the text names no date.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { certificates, crtOf, visitorsFile, visitorsCome, said } from './shared.mjs';

const file = shop().replace('bind :80', 'bind :443 ssl crt /etc/lab/shop.pem');
const files = {...visitorsFile, 'lb:/etc/haproxy/haproxy.cfg': file}, after = [visitorsCome('https://shop.example/')];
const get = 'curl -sS --cacert /etc/lab/ca.crt https://shop.example/ 2>&1 | head -n 1', until = name => `openssl x509 -noout -enddate -in /etc/lab/${name}`;
const reload = 'haproxy -D -f /etc/haproxy/haproxy.cfg -p /run/haproxy.pid -sf $(cat /run/haproxy.pid)';

mountLesson({
  right: 'B',
  example: {
    scene: {files, after, visitors: null, setup: certificates({old: {days: -1}, new: {}}, [['lb', 'shop.pem', ['old.crt', 'old.key']], ['lb', 'new.pem', ['new.crt', 'new.key']]])},
    said,
    hosts: ['lb', 'visitor'],
    chips: [reload, until('shop.pem'), get, 'date'],
    run: {
      on: 'lb', command: 'cp /etc/lab/new.pem /etc/lab/shop.pem', note: 'The file is replaced now.',
      before: list => list.length >= 3, until: list => list.length >= 8,
      after({list}) {
        const refused = list.filter(v => v.server === 'certificate').length;
        return refused === list.length && refused >= 5 ? {text: `In your run, ${refused} visitors came after the copy, and all of them got the error.`}
          : {odd: 'This run was unusual: not every visitor met the expired certificate. Choose Run to see it again.'};
      },
    },
  },
  fix: {
    scene: {files, after, visitors: null, setup: [...certificates({renewed: {}, old: {days: -1, key: 'renewed'}}, [['lb', 'shop.pem', ['old.crt', 'renewed.key']], ['lb', 'renewed.crt', ['renewed.crt']], ['lb', 'shop.key', ['renewed.key']]])]},
    said,
    hosts: ['lb', 'visitor'],
    chips: ['ls -l /etc/lab', until('shop.pem'), until('renewed.crt'), get],
    file: {},
    async check({on, visitors, text}) {
      if ((await on('lb', 'pidof haproxy')).code) return '<p>The balancer does not run. Choose <strong>Reload</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
      const list = (await visitors(6, 40000)).slice(1);
      if (list.length > 2 && list.every(v => v.code === '200')) return null;
      const crt = crtOf(text);
      if (!crt || !/^\s*bind\s+\S*:443\b.*\bssl\b/m.test(text)) return '<p>Visitors cannot reach the balancer by HTTPS. The <code>bind</code> line needs port 443, <code>ssl</code>, and <code>crt</code> with a file. Choose <strong>Undo all changes</strong>.</p>';
      const held = (await on('lb', `cat '${crt}'; cat '${crt}.key'`)).text;
      if (!/BEGIN CERTIFICATE/.test(held)) return '<p>There is no certificate in the file that <code>crt</code> names. Look at it with <code>cat</code> on lb.</p>';
      if ((await on('lb', `openssl x509 -checkend 0 -noout -in '${crt}'`)).code) return `<p>The file <code>${crt.replace(/[<&]/g, '')}</code> still begins with the expired certificate. Which two files must it be made from now?</p>`;
      if (!/PRIVATE KEY/.test(held)) return '<p>The new certificate is in the file, but its private key is not. HAProxy needs both.</p>';
      return '<p>The file on the disk is good now, but the visitors still get the expired certificate. What does HAProxy need, to read the file again?</p>';
    },
    answer: '<p>Put the new certificate and the key into the file that HAProxy reads, on lb:</p><pre class="code-block">cd /etc/lab\ncat renewed.crt shop.key &gt; shop.pem</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The file has the new certificate and its key, and HAProxy has read it. Every visitor gets a page by HTTPS again.',
  },
});
