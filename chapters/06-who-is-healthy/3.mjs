// 6.3 False alarms. inter is also the time that a server has to answer its check, so a check every 500 ms is a strict one. (With
// `timeout check` below inter, this version of HAProxy lets some late answers pass: notes.md.) In the example all three servers
// wait for one slow host. In the fix only web1 is slow: its program sits behind a slow loopback, 4 x 200 ms for a page.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { withPrices, ownProgram, everyWeb, basics, settle } from './shared.mjs';

const stat = 'echo "show stat" | socat stdio /run/haproxy.sock | cut -d, -f1,2,18,37,39';
const time = "curl -s -o /dev/null -w '%{time_total}\\n' http://10.0.2.11/";
const strict = 'check inter 500ms', file = shop({web1: strict, web2: strict, web3: strict}, {backend: ['option httpchk GET /']});

// How long HAProxy needs, at most, to find a stopped server, from the file: the longest of inter x fall. Other values keep their defaults.
function longest(text) {
  const units = {us: .001, ms: 1, s: 1000, m: 60000, h: 3600000, d: 86400000}, lines = text.replace(/#.*/g, '').split('\n');
  const usual = lines.filter(line => /^\s*default-server\s/.test(line)).join(' ');
  const last = (pattern, line) => [...`${usual} ${line}`.matchAll(pattern)].at(-1);
  return Math.max(...lines.filter(line => /^\s*server\s/.test(line)).map(line => {
    const inter = last(/\sinter\s+(\d+)(us|ms|s|m|h|d)?\b/g, line), fall = last(/\sfall\s+(\d+)/g, line);
    return (inter ? inter[1] * units[inter[2] ?? 'ms'] : 2000) * (fall ? +fall[1] : 3);
  }));
}

mountLesson({
  right: 'C',
  example: {
    scene: {files: {...withPrices, 'lb:/etc/haproxy/haproxy.cfg': file},
      setup: [['inside', 'nginx -c /etc/lab/prices.conf'], ...everyWeb('nginx -s reload')]},
    hosts: ['lb', 'inside', 'web1', 'visitor'],
    chips: [time, stat, 'tc qdisc del dev eth0 root'],
    run: {
      on: 'inside', command: 'tc qdisc add dev eth0 root netem delay 500ms', note: 'inside becomes slow now.',
      until: list => list.length >= 10 && list.slice(-8).every(v => v.code !== '200'),
      after({list}) {
        const pages = list.filter(v => v.code === '200').length;
        if (list.slice(-8).some(v => v.code === '200')) return {odd: 'This run was unusual: some checks were still in time. Choose Run to see it again.'};
        return {text: `In your run, ${pages === 1 ? 'one more visitor' : pages ? pages + ' more visitors' : 'no more visitors'} got a page. After that, everyone got an error.`};
      },
    },
  },
  fix: {
    scene: {files: {'web1:/etc/nginx/nginx.conf': ownProgram, 'lb:/etc/haproxy/haproxy.cfg': file},
      setup: [['web1', 'nginx -s reload'], ['web1', 'tc qdisc add dev lo root netem delay 200ms']]},
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: [time, stat, 'curl -s http://shop.example/'],
    file: {},
    async check(tools) {
      const {stat, visitors, wrong, text} = tools, first = await stat('servers'), hint = basics(first);
      if (hint) return hint;
      const blind = Object.keys(first).filter(name => first[name] === 'no check');
      if (blind.length) return `<p>The balancer does not check ${blind.join(' and ')} any more, so it would not notice when a server stops. Keep the check, and make it less strict.</p>`;
      const {checks, good} = await settle(tools, (now, checks) => now.web1 === 'UP' && /L[47]OK/.test(checks.web1), 12);
      if (Object.values(checks).some(check => /L4OK/.test(check))) return '<p>The check only connects now. It would not notice a server that answers with errors. Let it ask for a page, and give the servers more time for that.</p>';
      if (!good) return wrong ? '<p>Compare two times: the seconds that web1 needs for a page (the first command under <strong>Terminals</strong>, on lb), and the time that its line in the file gives it.</p>'
        : '<p>web1 still fails its checks. How long does it take for a page, and how long does the balancer wait for it?</p>';
      if (longest(text) > 12000) return '<p>web1 passes its checks now. But a server that has stopped would stay in use for too long, because several checks have to fail first. Choose a time between two checks that is shorter, but still long enough for web1.</p>';
      const list = (await visitors(14, 40000)).slice(2);
      if (list.some(v => v.code !== '200')) return '<p>Some visitors got an error. Choose <strong>Check</strong> once more, or <strong>Reset</strong> if you changed more than the balancer\'s file.</p>';
      return list.filter(v => v.server === 'web1').length < 2 ? '<p>web1 passes some of its checks, but not all of them, so it gets visitors only now and then. Give it a little more time.</p>' : null;
    },
    answer: '<p>web1 needs almost a second for a page, and its line gives it half a second. Two seconds are enough:</p><pre class="code-block">  server web1 10.0.2.11:80 check inter 2s</pre><p>Without <code>inter</code> it is two seconds as well. Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'web1 has enough time for its checks now, and it gets every third visitor again. A server that stops is still found after a few checks.',
  },
});
