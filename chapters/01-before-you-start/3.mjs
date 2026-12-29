// 1.3 Read an error. Three servers with three faults, in another order in the part to fix. The silent one: lb drops the
// packets for it (nft on lb, because lab-reset clears the rules there), so nothing comes back at all.
import { mountLesson } from '../../lesson.mjs';
import { ROUTE, again, site } from './shared.mjs';

const good = {pages: {'/': 'The shop: hats and shoes'}}, broken = {other: [500]};
const address = {web1: '10.0.2.11', web2: '10.0.2.12', web3: '10.0.2.13'};
const scene = ({stopped, silent, failing}) => ({
  files: Object.fromEntries([stopped, silent, failing].map(name => [`${name}:/etc/nginx/nginx.conf`, site(name === failing ? broken : good)])),
  setup: [ROUTE, again(failing), again(silent), [stopped, 'nginx -s stop'],
    ['lb', `nft add table ip cut; nft "add chain ip cut way { type filter hook forward priority 0; }"; nft add rule ip cut way ip daddr ${address[silent]} drop`]],
  balancer: false, visitors: false,
  ready: ['visitor', `curl -s http://${address[failing]}/ | grep -q 500 && ! curl -s http://${address[stopped]}/`],
});
const ask = Object.values(address).map(one => `curl -v -m 3 http://${one}/`);

mountLesson({
  right: 'C',
  example: {
    scene: scene({stopped: 'web1', silent: 'web2', failing: 'web3'}),
    hosts: ['visitor', 'web1', 'web2', 'web3'],
    chips: [...ask, 'ss -ltn', 'nginx'],
    run: {on: 'visitor', command: 'curl -v http://10.0.2.11/', shows: /Connection refused/},
  },
  fix: {
    scene: scene({stopped: 'web3', silent: 'web2', failing: 'web1'}),
    hosts: ['visitor', 'web1', 'web2', 'web3'],
    chips: [...ask, 'ss -ltn'],
    async check({on, wrong}) {
      const {text} = await on('visitor', 'curl -s -m 5 http://10.0.2.13/');
      if (/The shop/.test(text)) return null;
      return wrong ? '<p>A refusal comes at once, and names no status. Find the server that refuses. Then choose its name in the terminal, and start its web server with the command from the lesson.</p>'
        : '<p>The web server that was stopped still does not run. Ask each of the three servers from visitor. Which one <em>refuses</em> the connection?</p>';
    },
    answer: '<p>web1 answers with status 500, so its web server runs. web2 is silent. web3 refuses, so its web server is stopped. On web3:</p><pre class="code-block">nginx</pre>',
    passed: 'web3 refused because its web server was stopped, and now it answers again. web2 is silent, so somebody has to check that computer and the network on the way to it. web1 answers with status 500, so the fault is in the web server itself.',
  },
});
