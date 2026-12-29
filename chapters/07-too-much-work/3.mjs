// 7.3 Visitors who are slow on purpose. The frontend has only 8 places, so that few visitors can fill it. In the fix about three slow
// visitors come every second, so they hold about 3 places for each second that the balancer waits: 5 s or 3 s take all 8, and 2 s leave some free.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { slow, patient, sale, background, seconds } from './shared.mjs';

const scene = (lines, more = []) => ({files: {...sale.files, ...slow, ...patient, 'lb:/etc/haproxy/haproxy.cfg': shop({}, {frontend: ['maxconn 8', ...lines]})},
  setup: sale.setup, visitors: null, after: [...more, background('/etc/lab/visits')]});
const places = 'echo "show stat" | socat stdio /run/haproxy.sock | grep FRONTEND | cut -d, -f1,5,7';

mountLesson({
  right: 'C',
  example: {
    scene: scene([]),
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: ['/etc/lab/slow 8', 'pkill slow', places, 'curl -s -m 5 http://shop.example/'],
    run: {
      on: 'visitor', command: '/etc/lab/slow 8', note: 'Eight slow visitors come now.', before: 4,
      until: list => list.some(v => v.code === '000'),
      after({list}) {
        const lost = list.find(v => v.code === '000');
        return lost ? {text: `In your run, the next visitor waited ${seconds(lost.ms)} seconds, got no answer, and gave up.`}
          : {odd: 'This run was unusual: every visitor got a page. Choose Run to see it again.'};
      },
    },
  },
  fix: {
    scene: scene(['timeout http-request 10s'], [background('/etc/lab/slow 8 0.3')]),
    hosts: ['lb', 'visitor'],
    chips: [places],
    file: {},
    async check({on, visitors, text, wrong}) {
      const limit = (await on('lb', 'echo "show stat" | socat stdio /run/haproxy.sock | grep ^shop,FRONTEND | cut -d, -f7')).text.trim();
      if (!/^\d+$/.test(limit)) return '<p>The balancer does not run with this file. Choose <strong>Test the file</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
      if (limit !== '8') return '<p>This balancer has places for eight visitors, so leave <code>maxconn</code> at 8. Free the places sooner instead.</p>';
      // The places fill up again some seconds after a reload, so this watches for 14 seconds. The first two may have come before it.
      const late = v => v.code !== '200' || v.ms > 2000;
      const list = (await visitors(list => list.slice(2).filter(late).length > 1, 14000)).slice(2);
      // Visitors who still wait have not been counted. So a short list is a sign of waiting too: with free places more than 15 come.
      if (list.length >= 9 && !list.some(late)) return null;
      const said = '<p>Visitors still wait longer than two seconds, or give up.</p>';
      if (/timeout http-request\s+\d+\s*$/m.test(text)) return '<p>The number after <em>timeout http-request</em> has no unit, so HAProxy reads it as milliseconds.</p>' + said;
      if (!/^\s*timeout http-request\s/m.test(text)) return said + '<p>The file no longer says how long a request may take to arrive, so the slow visitors keep their places. Put the line back, with a time that fits.</p>';
      return said + (wrong ? '<p>Three slow visitors come every second, and each keeps a place until its time is over. With five seconds they would hold 3 × 5 = 15 places, and there are only eight.</p>'
        : '<p>The slow visitors hold every place. How long does the balancer wait for each of their requests?</p>');
    },
    answer: '<p>Three slow visitors come every second. With a limit of two seconds they hold about six of the eight places, and the others stay free:</p><pre class="code-block">  timeout http-request 2s</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The slow visitors still come, but each one loses its place after a short time. So there is always a place for the others. A larger balancer has more places and can wait longer: the manual suggests a few seconds.',
  },
});
