// 18.1 Find the servers by name. The run only looks: three addresses fill three of five places. In the part to fix the name
// server runs on inside and dns is off, so the answer is another address than the example's.
import { mountLesson } from '../../lesson.mjs';
import { found, listOf, dnsmasq, places, inPlaces, untilUp, LIST, NAME, address } from './shared.mjs';

const asked = 'echo "show resolvers" | socat stdio /run/haproxy.sock';

mountLesson({
  right: 'B',
  example: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': found(), [`dns:${LIST}`]: listOf([1, 2, 3])}, setup: [['dns', dnsmasq]], ready: ['lb', untilUp(3)]},
    hosts: ['lb', 'visitor', 'dns', 'web1', 'web2', 'web3'],
    chips: [places, `nslookup ${NAME} 10.0.1.53`, `cat ${LIST}`, 'curl -s http://shop.example/'],
    run: {on: 'lb', command: places, shows: /^(?=(?:[^]*UP,10\.0\.2\.1[123]:80){3})(?=(?:[^]*MAINT \(resolution\)){2})/},
  },
  fix: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': found(), [`inside:${LIST}`]: listOf([1, 2, 3])}, setup: [['inside', dnsmasq], ['dns', 'ip link set eth0 down']]},
    hosts: ['lb', 'visitor', 'inside', 'web1', 'web2', 'web3'],
    chips: [places, asked, `nslookup ${NAME} 10.0.2.50`, 'curl -s http://shop.example/'],
    file: {},
    async check({on, visitors, pause, wrong}) {
      const state = (await on('lb', 'echo "show servers state servers" | socat stdio /run/haproxy.sock')).text;
      if (!/^\d+ servers /m.test(state)) return '<p>The balancer does not run with these servers. Choose <strong>Test the file</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
      if (!state.includes(NAME)) return `<p>The file no longer has the name <code>${NAME}</code>, so the balancer would not see the next change of the list. Put the name back, and let the name server give the addresses.</p>`;
      let now = {};
      const up = () => [1, 2, 3].filter(n => now[address(n)] === 'UP').length;
      for (let i = 0; i < 24; i++) { now = await inPlaces(on); if (up() === 3) break; await pause(250); }
      if (!Object.keys(now).length) return wrong ? '<p>The balancer still gets no answer from a name server. Which line says where the name server is? Compare its address with the picture above.</p>'
        : '<p>All the places are empty: the balancer has not one address. Which host does it ask for them?</p>';
      if (up() < 3) return '<p>The name server answers now, but not all of the three servers are in use. Is there a place for each of them, and does each one run?</p>';
      const list = (await visitors(8, 30000)).slice(2);
      return list.length < 6 || list.some(v => v.code !== '200') ? '<p>The balancer has found the servers, but a visitor still got an error. Choose <strong>Check</strong> once more.</p>' : null;
    },
    answer: '<p>The balancer still asks the old address, 10.0.1.53. The name server now runs on inside, so the line should be:</p><pre class="code-block">  nameserver dns 10.0.2.50:53</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The balancer asks the name server on inside, and has found web1, web2 and web3. No address of a web server stands in its file.',
  },
});
