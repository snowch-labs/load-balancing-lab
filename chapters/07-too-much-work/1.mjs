// 7.1 A queue. A server makes one sale page at a time, in a little more than 2 s, so 12 visitors would need four rounds: they would wait
// 0, 2.2, 4.4 and 6.6 s for a server. With a queue of 3 s two rounds get a page. In the fix the third round waits 4.4 s, so 5 s are enough,
// and neither the example's 3 s nor 4 s are.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { sale, crowd, background, seconds } from './shared.mjs';

const one = {web1: 'check maxconn 1', web2: 'check maxconn 1', web3: 'check maxconn 1'};
const scene = (wait, more) => ({...sale, files: {...sale.files, ...crowd, 'lb:/etc/haproxy/haproxy.cfg': shop(one, {backend: [`timeout queue ${wait}`]})}, visitors: null, ...more});
const full = 'echo "show stat" | socat stdio /run/haproxy.sock | cut -d, -f1-5';

// The errors have no seconds beside them, so that all marks of a crowd fit on a phone. An error of the balancer has the name "error".
const strip = {rows: ['web1', 'web2', 'web3', 'error'], ownErrors: true,
  said: ({code, server, ms}) => `${code === '200' ? 'a page from ' + server : code === '000' ? 'no answer' : 'error ' + code}, after ${seconds(ms)} s`};

mountLesson({
  right: 'C',
  example: {
    scene: scene('3s'),
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'], ...strip,
    chips: ['/etc/lab/crowd 12', '/etc/lab/crowd 6', 'curl -s http://shop.example/', full],
    run: {
      on: 'visitor', command: '/etc/lab/crowd 12',
      shows: /12 visitors at once: 6 pages, 6 errors/,
      odd: 'This run was unusual: six pages and six errors are the usual result. Choose Run to see it again.',
    },
  },
  fix: {
    scene: scene('1s', {after: [background('/etc/lab/crowd 9 3')]}),
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'], ...strip,
    chips: ['/etc/lab/crowd 9', full],
    file: {},
    async check({on, stat, text, wrong}) {
      const limits = await stat('servers', {field: 'slim'});
      if (!['web1', 'web2', 'web3'].every(name => name in limits)) return '<p>All three servers belong in the backend. Put the missing line back, or choose <strong>Reset</strong>.</p>';
      const [, pages] = /9 visitors at once: (\d+) pages/.exec((await on('visitor', '/etc/lab/crowd 9')).text) ?? [];
      if (pages === undefined) return '<p>The nine visitors did not come. Choose <strong>Check</strong> once more, or choose <strong>Reset</strong>.</p>';
      if (pages === '9') return null;
      const result = `<p>Nine visitors came at once, and ${pages === '0' ? 'none' : pages} of them got a page.</p>`;
      if (Object.values(limits).some(limit => limit !== '1')) return result + '<p>A server can make only one sale page at a time, and answers a second visitor with an error. So each line that begins with <code>server</code> needs its limit of one.</p>';
      if (/timeout queue\s+\d+\s*$/m.test(text)) return result + '<p>The number after <em>timeout queue</em> has no unit, so HAProxy reads it as milliseconds.</p>';
      return result + (wrong ? '<p>Nine visitors at three servers are three rounds. The last round has to wait until two pages have been made, one after the other. Each takes a little more than two seconds.</p>'
        : '<p>The servers can make all nine pages, but some visitors are turned away before a server is free. Which line says how long a visitor may wait?</p>');
    },
    answer: '<p>The last three visitors wait for two pages of a little more than two seconds each, which is about four and a half seconds. So the queue has to be longer than that:</p><pre class="code-block">  timeout queue 6s</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'All nine visitors get a page. The last three wait longest, but nobody is turned away while the servers can still help.',
  },
});
