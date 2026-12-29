// 17.1 Nothing to follow. HAProxy listens on port 53 for TCP, so a question over UDP is refused by the kernel. The fix has IPVS
// with a service for TCP (-t), which fails in the same way.
import { mountLesson } from '../../lesson.mjs';
import { START, sharing, shared, answer } from './shared.mjs';

const ask = 'nslookup -type=a who.example 10.0.1.1', names = {}, start = [];
for (const n of [1, 2, 3]) {
  names[`web${n}:/etc/lab/names`] = `10.0.2.1${n} who.example\n`;
  start.push([`web${n}`, START]);
}
const haproxy = `defaults
  mode tcp
  timeout connect 2s
  timeout client 10s
  timeout server 5s

listen names
  mode tcp
  bind :53
  server web1 10.0.2.11:53
  server web2 10.0.2.12:53
  server web3 10.0.2.13:53
`;

mountLesson({
  right: 'C',
  example: {
    scene: {files: {...names, 'lb:/etc/haproxy/haproxy.cfg': haproxy}, setup: start, visitors: false, ready: ['lb', 'ss -ltn | grep -q :53']},
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: ['ss -lntu', ask, 'cat /etc/haproxy/haproxy.cfg'],
    run: {on: 'visitor', command: ask, shows: /Connection refused[^]*no servers could be reached/},
  },
  fix: {
    scene: {files: {...names, 'lb:/etc/lab/share.sh': sharing('-t')}, setup: [...start, ['lb', 'sh /etc/lab/share.sh']], balancer: false, visitors: false},
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: [ask, 'ipvsadm -Ln'],
    file: {host: 'lb', path: '/etc/lab/share.sh', name: 'balancer', test: 'sh -n /etc/lab/share.sh', reload: 'sh -e /etc/lab/share.sh'},
    async check({on, wrong}) {
      const now = await shared(on);
      if (!now.UDP) return now.TCP && wrong ? '<p>IPVS still shares only TCP connections on port 53. Which option in step 3 is for the other kind of service?</p>'
        : '<p>IPVS on lb has no service for these questions. Do they come over TCP or UDP? Compare that with the options in the file.</p>';
      if (now.UDP.length < 3) return `<p>IPVS now has a service over UDP, but ${now.UDP.length ? 'not all three name servers are' : 'no name server is'} in it. Each server has a line of its own in the file.</p>`;
      const got = new Set();
      for (let i = 0; i < 6 && got.size < 3; i++) {
        const address = await answer(on, 'visitor', 'who.example', '10.0.1.1');
        if (!address) return /Route|Tunnel/.test(now.text) ? '<p>The questions reach the name servers, but the answers do not come back through lb. Which option at the end of a server\'s line does that?</p>'
          : '<p>IPVS shares the questions, but one got no answer. Do all three name servers still run? If not, choose <strong>Reset</strong>.</p>';
        got.add(address);
      }
      return got.size < 3 ? '<p>Visitors get answers, but not from all three name servers in turn. Look at the end of the line that adds the service.</p>' : null;
    },
    answer: `<p>The questions come over UDP, and the file sets up a service over TCP. Every <code>-t</code> has to be <code>-u</code>:</p><pre class="code-block">${sharing('-u')}</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>`,
    passed: 'IPVS now shares the questions over UDP, and all three name servers answered. Name servers use TCP as well, for long answers, so a real one needs both services.',
  },
});
