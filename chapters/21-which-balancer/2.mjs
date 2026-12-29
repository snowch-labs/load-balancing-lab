// 21.2 What each one does well. HAProxy keeps its defaults (a check every 2 s, down after 3 failures, 3 retries at the same server), so
// one of its visitors waits about 3 s for a 503, and sometimes a second one does before the check has found out. The two rows are visitors of the two balancers, so each has a loop of its own.
import { mountLesson } from '../../lesson.mjs';
import { shop, web } from '../../configs.mjs';
import { balancer, NGINX, DOWN, listed } from './shared.mjs';

const VISITORS = `#!/bin/bash
# Visitors of one balancer, one after another: visitors-of NAME ADDRESS
trap '' PIPE      # a connection that is cut must not end this script
mkfifo /tmp/.pause.$$; exec 9<>/tmp/.pause.$$
while :; do
  code=000 a=\${EPOCHREALTIME/./}
  if exec 3<>/dev/tcp/$2/80; then
    printf 'GET / HTTP/1.1\\r\\nHost: shop.example\\r\\nConnection: close\\r\\n\\r\\n' >&3
    read -r -t 20 line <&3; line=\${line#* }; code=\${line%% *}
    while read -r -t 20 line <&3; do :; done
    exec 3<&- 3>&-
  fi 2>/dev/null
  b=\${EPOCHREALTIME/./}
  printf '\\035V %s %s %s\\037' "\${code:-000}" "$1" $(((b - a) / 1000)) > /dev/ttyS0
  read -r -t 0.5 -u 9
done
`;
const start = (name, address) => ['visitor', `setsid /etc/lab/visitors-of ${name} ${address} </dev/null >/dev/null 2>&1 &`];
const of = (list, name) => list.filter(v => v.server === name), bad = v => v.code !== '200';
const get = 'for i in 1 2 3 4 5 6; do curl -s -o /dev/null -w "%{http_code} " http://shop.example/; done';

mountLesson({
  right: 'B',
  example: {
    scene: {
      files: {'lb:/etc/haproxy/haproxy.cfg': shop(), [`lb2:${NGINX}`]: balancer(), 'visitor:/etc/lab/visitors-of': {text: VISITORS, mode: '755'}},
      setup: [['lb2', 'nginx']], after: [start('HAProxy', '10.0.1.1'), start('nginx', '10.0.1.2')], visitors: null,
    },
    rows: ['HAProxy', 'nginx'], ownErrors: true,
    hosts: ['web2', 'lb', 'lb2', 'visitor', 'web1', 'web3'],
    chips: ['nginx', 'nginx -s stop', 'cat /etc/haproxy/haproxy.cfg', `cat ${NGINX}`],
    run: {
      on: 'web2', command: 'nginx -s stop', note: 'web2 stops now.',
      before: list => of(list, 'HAProxy').length >= 5 && of(list, 'nginx').length >= 5,
      until(list) {
        const mine = of(list, 'HAProxy'), at = mine.findLastIndex(bad);
        return at >= 0 && mine.length - at > 3;
      },
      after({list}) {
        const errors = of(list, 'HAProxy').filter(bad), others = of(list, 'nginx');
        if (!errors.length) return {odd: 'This run was unusual: no visitor of HAProxy met web2 before the check found out. Choose Run to see it again.'};
        return {text: `In your run, ${['one visitor', 'two visitors'][errors.length - 1] ?? 'some visitors'} of HAProxy waited ${(errors[0].ms / 1000).toFixed(1)} seconds and got an error. In that time nginx had ${others.length} visitors, and ${others.some(bad) ? 'some of them got an error' : 'all of them got a page'}.`,
          odd: others.some(bad) ? 'This run was unusual: a visitor of nginx got an error too. Choose Run to see it again.'
            : errors.length > 2 ? 'This run was unusual: more than two visitors got an error. Choose Run to see it again.' : ''};
      },
    },
  },
  fix: {
    scene: {
      files: {[`lb:${NGINX}`]: balancer(), [`web2:${NGINX}`]: web({status: 500, page: 'web2 has a fault\\n'})},
      setup: [['web2', 'nginx -s reload'], ['lb', 'nginx']], balancer: false,
    },
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: [get, 'curl -s http://shop.example/', `cat ${NGINX}`],
    file: {path: NGINX, name: 'balancer'},
    async check({on, visitors, text, wrong}) {
      if ((await on('lb', 'curl -s -o /dev/null -w "%{http_code}" http://10.0.2.12/')).text.trim() !== '500') return '<p>web2 no longer answers with the error 500. Choose <strong>Reset</strong>, and change only the balancer\'s file.</p>';
      const list = (await visitors(8, 30000)).slice(1);
      if (!list.length || list.every(v => v.code === '000')) return DOWN;
      if (!listed(text).includes('web2')) return '<p>web2 is out of the list. Visitors are safe now, but web2 would get none after its repair. Put its line back, and let nginx deal with the error.</p>';
      if (list.some(v => v.code === '500')) return wrong ? '<p>Some visitors still get the error 500. nginx tries the next server only in the cases that <code>proxy_next_upstream</code> names. Step 3 shows the word for the status 502.</p>'
        : '<p>Some visitors still get the error 500. nginx passes it on, because the connection to web2 worked. Which setting says when to try the next server? Look at step 3 again.</p>';
      if (list.some(v => v.code !== '200')) return '<p>Some visitors still get an error. Choose <strong>Check</strong> once more.</p>';
      // The other half: a server that stops. web3 goes off for a moment, and comes back. After one failure nginx leaves it alone for ten
      // seconds, so the error can come to a visitor of the row or to one of these requests: both count.
      let codes, row;
      try {
        const soon = visitors(6, 20000);
        await on('web3', 'nginx -s stop');
        codes = (await on('visitor', get)).text;
        row = await soon;
      } finally { await on('web3', 'nginx'); }
      return /200/.test(codes) && !/[^2\D]\d\d/.test(codes) && row.length && row.every(v => v.code === '200') ? null
        : '<p>web2 is no longer a problem. But when we stopped web3 for a moment, a visitor got an error. Your line replaces what nginx does without a line, so it has to name those cases too.</p>';
    },
    answer: '<p>Name the status 500 in the line, beside the two cases that nginx has without a line:</p><pre class="code-block">    listen 80;\n    proxy_next_upstream error timeout http_500;</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'When web2 answers with 500, nginx now asks another server, and leaves web2 alone for ten seconds. nginx does this only for requests that can safely be sent twice. An order that was sent with <code>POST</code> does not go to a second server.',
  },
});
