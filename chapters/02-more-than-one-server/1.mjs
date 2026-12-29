// 2.1 What a balancer does. The example has two servers, so its lines do not mend the file, which lacks the third. No visitors
// come by themselves in the example: they would take turns too, and the four answers would skip a server.
import { mountLesson } from '../../lesson.mjs';
import { FILE, bare, without, nextVisitors } from './shared.mjs';

const two = without('web3', bare());
const file = two.replace('global\n', '# Lesson 2.2 explains these:\nglobal\n').replace('\nbackend servers', '\n# The list of servers:\nbackend servers');

mountLesson({
  right: 'C',
  example: {
    scene: {files: {[FILE]: two}, visitors: false},
    hosts: ['visitor', 'lb', 'web1', 'web2'],
    chips: ['curl -s http://shop.example/', 'curl -s http://10.0.2.11/', 'cat /etc/haproxy/haproxy.cfg'],
    run: {on: 'visitor', command: 'for i in 1 2 3 4; do curl -s http://shop.example/; done', shows: /(web1\n.*web2\n.*web1\n.*web2)|(web2\n.*web1\n.*web2\n.*web1)/},
  },
  fix: {
    scene: {files: {[FILE]: file}},
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: ['curl -s http://10.0.2.13/', 'curl -s http://shop.example/'],
    file: {},
    async check({visitors, wrong}) {
      const {errors, servers, few} = await nextVisitors(visitors);
      if (errors.includes('000')) return '<p>The balancer does not answer. Choose <strong>Test the file</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
      if (errors.length) return '<p>Some visitors get an error, so the balancer sends them to a place where no server answers. Compare the addresses and ports in the list with the picture.</p>';
      if (few) return '<p>Too few visitors came to be sure. Choose <strong>Check</strong> once more.</p>';
      if (!servers.has('web3')) return wrong ? '<p>web3 still gets no visitors. Its line needs the same four things as the line of web2, with web3\'s own name and address. The address is in the picture.</p>'
        : '<p>web3 still gets no visitors. How does the balancer know which servers there are? Look at step 3 again.</p>';
      if (!servers.has('web1') || !servers.has('web2')) return '<p>web3 gets visitors now, but another server gets none. All three belong in the list.</p>';
      return null;
    },
    answer: '<p>The list has no line for web3. Add this line at the end of the file:</p><pre class="code-block">  server web3 10.0.2.13:80</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The balancer now knows web3, and the three servers take turns. The visitors did not have to learn a new address.',
  },
});
