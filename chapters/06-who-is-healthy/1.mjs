// 6.1 A server stops. web2 stops right after its own turn, and the file keeps HAProxy's defaults (a check every 2 s, down after 3
// failures). So the next visitor for web2 always gives up after three retries, about 3 s, and gets the error. With faster
// checks HAProxy could find out during the retries, and pass that visitor on to another server.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';

const stat = 'echo "show stat" | socat stdio /run/haproxy.sock | cut -d, -f1,2,18';
const servers = ['web1', 'web2', 'web3'];

mountLesson({
  right: 'C',
  example: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': shop()}},
    hosts: ['web2', 'web1', 'web3', 'lb', 'visitor'],
    chips: ['nginx', 'nginx -s stop', 'curl -s http://shop.example/', stat, 'ss -ltn'],
    run: {
      on: 'web2', command: 'nginx -s stop', note: 'web2 stops now.',
      before: list => list.length >= 6 && servers.every(name => list.slice(-6).some(v => v.server === name)) && list.at(-1).server === 'web2',
      until(list) {
        const at = list.findLastIndex(v => v.code !== '200');
        return at >= 0 && list.length - at > 8 && list.slice(-8).every(v => v.server !== 'web2');
      },
      after({list}) {
        const errors = list.filter(v => v.code !== '200');
        if (!errors.length) return {odd: 'This run was unusual: no visitor met web2 before the check found out. Choose Run to see it again.'};
        return {text: `In your run, ${errors.length === 1 ? 'one visitor' : errors.length + ' visitors'} waited ${(errors[0].ms / 1000).toFixed(1)} seconds and got an error.`,
          odd: errors.length > 2 ? 'This run was unusual: more than two visitors got an error. Choose Run to see it again.' : ''};
      },
    },
  },
  fix: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': shop({web3: ''})}, setup: [['web3', 'nginx -s stop']]},
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: [stat, 'curl -s http://shop.example/', 'ss -ltn'],
    file: {},
    async check({stat, visitors, pause, wrong}) {
      let now = await stat('servers');
      if (!now.web1 && !now.web2 && !now.web3) return '<p>The balancer does not run with these servers. Choose <strong>Test the file</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
      if (!now.web3) return '<p>web3 is no longer in the list, so visitors are safe now, but web3 would get none when it is back. Put its line back, and let the balancer find out by itself whether web3 works.</p>';
      if (!now.web1 || !now.web2) return '<p>web1 and web2 both belong in the list. Put their lines back.</p>';
      if (now.web3 === 'no check') return wrong ? '<p>Compare the three lines that begin with <code>server</code>. What do web1 and web2 have at the end that web3 does not?</p>'
        : '<p>The balancer still sends visitors to web3. What tells it that a server has stopped? Look at step 3 again.</p>';
      if (now.web1 === 'no check' || now.web2 === 'no check') return '<p>web3 is checked now, but another server has lost its <code>check</code>. All three need it.</p>';
      for (let i = 0; i < 80 && !now.web3.startsWith('DOWN'); i++) { await pause(250); now = await stat('servers'); }
      if (!now.web3.startsWith('DOWN')) return '<p>web3 answers its checks, so it runs. It should stay off for the repair: choose <strong>Reset</strong>, and change only the balancer\'s file.</p>';
      // A visitor who came before the check knew may still be waiting, so the first two do not count.
      const list = (await visitors(8, 30000)).slice(2);
      return list.length < 6 || list.some(v => v.code !== '200') ? '<p>The balancer knows that web3 is off, but some visitors still get an error. Choose <strong>Check</strong> once more.</p>' : null;
    },
    answer: '<p>The line of web3 has no <code>check</code>, so the balancer never notices that web3 is off. The line should be:</p><pre class="code-block">  server web3 10.0.2.13:80 check</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The balancer now checks web3 too. It found that web3 is off, and every visitor gets a page from web1 or web2. When web3 is back, it gets visitors again.',
  },
});
