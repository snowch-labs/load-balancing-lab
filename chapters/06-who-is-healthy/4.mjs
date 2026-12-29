// 6.4 Try another server. With roundrobin, HAProxy 2.6 passes a visitor on at the first new try, also without the 1 of
// `option redispatch 1` (notes.md). In the fix web3 is off for 2.5 s at a time: too short for three failed checks, 2 s apart, so
// the errors go on until `retries 0` is gone.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { basics } from './shared.mjs';

const moved = 'echo "show stat" | socat stdio /run/haproxy.sock | cut -d, -f1,2,17';
const servers = ['web1', 'web2', 'web3'];
const restarts = 'setsid bash -c "while :; do sleep 6; nginx -s quit; sleep 2.5; nginx; done" </dev/null >/dev/null 2>&1 &';

mountLesson({
  right: 'C',
  example: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': shop({}, {backend: ['option redispatch']})}},
    hosts: ['lb', 'web2', 'visitor'],
    chips: [moved, 'nginx', 'nginx -s quit', 'curl -s http://shop.example/'],
    run: {
      on: 'web2', command: 'nginx -s quit', note: 'web2 stops now.',
      before: list => list.length >= 6 && servers.every(name => list.slice(-6).some(v => v.server === name)) && list.at(-1).server === 'web2',
      until: (list, seconds) => seconds > 8 && list.length >= 9 && list.slice(-6).every(v => v.server !== 'web2'),
      async after({list, stat}) {
        const errors = list.filter(v => v.code !== '200').length, count = +(await stat('servers', {field: 'wredis'})).web2;
        if (errors) return {odd: 'This run was unusual: a visitor was with web2 at the moment when it stopped, and got an error. Choose Run to see it again.'};
        if (!count) return {odd: 'This run was unusual: no visitor met web2 before the check found out. Choose Run to see it again.'};
        return {text: `In your run, the balancer sent ${count === 1 ? 'one visitor' : count + ' visitors'} on from web2 to another server. Of all visitors, none waited longer than ${(Math.max(...list.map(v => v.ms)) / 1000).toFixed(1)} seconds.`};
      },
    },
  },
  fix: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': shop({}, {backend: ['option redispatch', 'retries 0']})}, after: [['web3', restarts]]},
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: [moved, 'curl -s http://shop.example/', 'ss -ltn'],
    file: {},
    async check({stat, visitors, wrong}) {
      const first = await stat('servers'), hint = basics(first);
      if (hint) return hint;
      const blind = servers.filter(name => first[name] === 'no check');
      if (blind.length) return `<p>The balancer does not check ${blind.join(' and ')} any more. When a server stops for good, only the check can take it out. Put <code>check</code> back at the end of its line.</p>`;
      const failed = async () => +(await stat('servers', {field: 'chkfail'})).web3, before = await failed();
      // Two rounds of web3. A visitor who came before the reload may still be waiting, so the first two do not count.
      const list = (await visitors(() => false, 19000)).slice(2);
      if (list.some(v => v.code !== '200')) return wrong ? '<p>Some visitors still get an error. The balancer can send a visitor to another server only when it tries again. How often may it try again in this file?</p>'
        : '<p>Some visitors still get an error. Look at the line below the one with <code>redispatch</code>. What does it say, and what does it say in step 3?</p>';
      if (list.some(v => v.ms >= 1000)) return '<p>No visitor gets an error now, but some wait a second or more. The balancer waits for web3 to come back. Let it try another server.</p>';
      if (!list.some(v => v.server === 'web3')) return '<p>web3 got no visitors, although it was on for most of the time. It should get visitors whenever it is on.</p>';
      return await failed() > before ? null : '<p>web3 was not off during this check, so the check shows nothing. Choose <strong>Reset</strong>, and change only the balancer\'s file.</p>';
    },
    answer: '<p>With <code>retries</code> at 0 the balancer never tries again, so it cannot try another server either. Allow at least one new try:</p><pre class="code-block">  retries 3</pre><p>Without this line it is 3 as well. Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The balancer now tries again, and it does so with another server. web3 still stops and starts, and no visitor notices.',
  },
});
