// 17.3 Check a service without connections. A hanging program (kill -STOP) and not a host that is off: when the host is off, Linux on
// lb notices after a few seconds (no ARP answer), and a UDP_CHECK with a long enough connect_timeout fails after all.
import { mountLesson } from '../../lesson.mjs';
import { START, PID, ASK, KEEPALIVED, KEEPALIVED_START, sharing, keepalived, askers, said, shared } from './shared.mjs';

const HANG = `kill -STOP ${PID}`;
const files = servers => ({...Object.fromEntries(servers.map(host => [`${host}:/etc/lab/names`, `10.0.2.1${host.at(-1)} who.example\n`])), 'visitor:/etc/lab/ask': {text: ASK, mode: '755'}});
const three = ['web1', 'web2', 'web3'], two = ['web1', 'web2'];

mountLesson({
  right: 'C',
  example: {
    scene: {files: {...files(three), 'lb:/etc/lab/share.sh': sharing('-u')}, setup: [...three.map(host => [host, START]), ['lb', 'sh /etc/lab/share.sh']],
      balancer: false, after: [askers('who.example')], visitors: null},
    hosts: ['web2', 'web1', 'web3', 'lb', 'visitor'],
    said,
    chips: [`kill -CONT ${PID}`, HANG, 'ipvsadm -Ln'],
    run: {
      on: 'web2', command: HANG, note: 'web2 hangs now.',
      before: 4,
      until: (list, seconds) => seconds >= 15 && list.filter(v => v.code !== '200').length >= 4,
      after({list}) {
        const none = list.filter(v => v.code !== '200').length;
        return {text: `In your run, ${none} of ${list.length} visitors got no answer.`,
          odd: none > list.length / 2 || list.some(v => v.server === 'web2') && list.findLastIndex(v => v.server === 'web2') > 1 ? 'This run was unusual: the questions did not take turns. Choose Run to see it again.' : ''};
      },
    },
  },
  fix: {
    scene: {files: {...files(two), 'lb:/etc/keepalived/keepalived.conf': keepalived({servers: two, check: ['UDP_CHECK {', '}']})},
      setup: [...two.map(host => [host, START]), ['web2', HANG], ['lb', KEEPALIVED_START]], balancer: false, after: [askers('who.example')], visitors: null, ready: ['lb', 'ipvsadm -Ln | grep -q 10.0.2.12']},
    hosts: ['lb', 'visitor', 'web1', 'web2'],
    rows: two,
    said,
    chips: ['ipvsadm -Ln', 'nslookup -type=a who.example 10.0.1.1'],
    file: KEEPALIVED,
    async check({on, visitors, pause, wrong, text}) {
      const list = async () => (await shared(on)).UDP;
      const without = async (host, tries) => { for (let i = 0; i < tries; i++) { if (!(await list())?.includes(host)) return true; await pause(400); } return false; };
      if (!(await list())) return '<p>IPVS has no service over UDP for port 53. Compare the first lines of the file with the example in step 3, or choose <strong>Undo all changes</strong>.</p>';
      for (const n of [1, 2]) if (!new RegExp(`^\\s*real_server\\s+10\\.0\\.2\\.1${n}\\s`, 'm').test(text)) return `<p>web${n} is no longer in the file. Then it would get no questions when all is well again. Put its part back, and let keepalived find out who answers.</p>`;
      if (!/^State:\s+T/m.test((await on('web2', `cat /proc/${PID}/status`)).text)) return '<p>The name server on web2 does not hang any more. That helps today, but keepalived would miss it the next time. Choose <strong>Reset</strong>, and change only the file.</p>';
      if (!(await without('web2', 25))) return wrong ? '<p>keepalived still takes web2 as healthy. Step 3 has two kinds of check. Which one needs an answer?</p>'
        : '<p>web2 is still in the list of IPVS, although it says nothing. What does its check take as a good sign? Look at step 3 again.</p>';
      await pause(3000);
      if (!(await list())?.includes('web1')) return '<p>keepalived has taken out web1 too, and web1 works. Its check gets no good answer. Does it ask for a name that this server knows, and for an address?</p>';
      const got = (await visitors(7, 30000)).slice(2);
      if (got.length < 5 || got.some(v => v.code !== '200')) return '<p>keepalived has taken out web2, but some visitors still got no answer. Choose <strong>Check</strong> once more.</p>';
      await on('web1', HANG);
      const noticed = await without('web1', 25);
      await on('web1', `kill -CONT ${PID}`);
      return noticed ? null : '<p>web2 is out now. Then Check made web1 hang for a few seconds, and keepalived did not notice. web1 needs the same check as web2.</p>';
    },
    answer: '<p>A server that says nothing passes <code>UDP_CHECK</code>. Both servers need a check that asks for a name they know:</p><pre class="code-block">    DNS_CHECK {\n      name who.example\n      type A\n    }</pre><p>Put this in both parts in place of <code>UDP_CHECK</code>. Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'keepalived now asks each server a real question. It took out web2, and every visitor got an answer from web1. Check also made web1 hang for a few seconds, and keepalived noticed that too.',
  },
});
