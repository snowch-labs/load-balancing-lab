// 17.2 Balance the name servers. Each server has its own file. In the example only web1's file changes. In the fix every file is
// right, but web3's dnsmasq started before its file was changed.
import { mountLesson } from '../../lesson.mjs';
import { START, PID, ASK, sharing, askers, saidAddress, shared, answer } from './shared.mjs';

const servers = ['web1', 'web2', 'web3'];
const CHAT = ['10.0.1.20', '10.0.1.21'], PAY = ['10.0.1.30', '10.0.1.31'], rows = ['old', 'new'];
const scene = (name, addresses, address, setup) => ({
  files: {...Object.fromEntries(servers.map(host => [`${host}:/etc/lab/names`, `${address} ${name}\n`])), 'visitor:/etc/lab/ask': {text: ASK, mode: '755'}, 'lb:/etc/lab/share.sh': sharing('-u')},
  setup: [...setup, ['lb', 'sh /etc/lab/share.sh']], balancer: false, after: [askers(name, addresses)], visitors: null,
});

mountLesson({
  right: 'B',
  example: {
    scene: scene('chat.example', CHAT, CHAT[0], servers.map(host => [host, START])),
    hosts: ['lb', 'web1', 'web2', 'web3', 'visitor'],
    rows,
    said: saidAddress(...CHAT),
    chips: ['nslookup -type=a chat.example 10.0.2.11', 'cat /etc/lab/names', `kill -HUP ${PID}`, 'ipvsadm -Ln'],
    run: {
      on: 'web1', command: `echo "10.0.1.21 chat.example" > /etc/lab/names; kill -HUP ${PID}`, note: 'web1 has the new address now.',
      before: 4,
      until: list => list.length >= 9 && list.some(v => v.server === 'new'),
      after({list}) {
        const fresh = list.filter(v => v.server === 'new').length;
        return {text: `In your run, ${fresh} of the next ${list.length} visitors got the new address.`,
          odd: fresh < 2 || fresh > list.length / 2 || list.some(v => v.code !== '200') ? 'This run was unusual: the answers did not take turns. Choose Run to see it again.' : ''};
      },
    },
  },
  fix: {
    scene: scene('pay.example', PAY, PAY[1], [['web1', START], ['web2', START],
      ['web3', `echo "10.0.1.30 pay.example" > /etc/lab/names; ${START}; sleep 0.5; echo "10.0.1.31 pay.example" > /etc/lab/names`]]),
    hosts: ['lb', 'web1', 'web2', 'web3', 'visitor'],
    rows,
    said: saidAddress(...PAY),
    chips: ['nslookup -type=a pay.example 10.0.2.11', 'cat /etc/lab/names', 'ipvsadm -Ln'],
    async check({on, visitors, wrong}) {
      const got = {};
      for (const server of servers) got[server] = await answer(on, 'lb', 'pay.example', server);
      const silent = servers.find(server => !got[server]), old = servers.some(server => got[server] !== '10.0.1.31');
      if (silent) return `<p>The name server on ${silent} gives no address for <code>pay.example</code>. All three should answer. Choose <strong>Reset</strong> if you are not sure what has changed.</p>`;
      if (old) return wrong ? '<p>One name server still gives an old address, although its file is right. Has the program read the file since it was changed?</p>'
        : '<p>One name server still gives an old address. To find it, ask each of the three directly from lb, as in step 3.</p>';
      if ((await shared(on)).UDP?.length !== 3) return '<p>The answers are right now, but lb no longer shares the questions among all three name servers. Choose <strong>Reset</strong>, and mend the one with the old answer.</p>';
      const list = (await visitors(8, 30000)).slice(2);
      return list.length < 6 || list.some(v => v.server !== 'new') ? '<p>The three name servers are right, but some visitors still got something else. Choose <strong>Check</strong> once more.</p>' : null;
    },
    answer: `<p>web3 gives the old address. Its file is right, but dnsmasq has not read it since the change. Run this on web3:</p><pre class="code-block">kill -HUP ${PID}</pre><p>Then choose <strong>Check</strong>.</p>`,
    passed: 'web3 has read its file again. All three name servers now give the same address, so it does not matter which one gets the question.',
  },
});
