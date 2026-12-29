// 20.3 Two layers. IPVS on lb in front of two HAProxys, on lb2 and inside. inside gets a second interface in the network 10.0.1.0/24
// here, so that both HAProxys answer the visitors directly. lab-reset leaves that interface, without its address.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { quiet, table, tableOf } from './shared.mjs';

const ADDRESS = '10.0.1.100', CONFIG = shop({}, {frontend: ['http-response set-header x-balancer %[hostname]']});
const START = 'haproxy -D -f /etc/lab/haproxy.cfg -p /run/haproxy.pid', RUN = `curl -s -w "through %header{x-balancer}\\n" http://${ADDRESS}/[1-6]`;
const scene = off => ({
  balancer: false, visitors: off ? {to: ADDRESS} : false,
  files: {'lb2:/etc/lab/haproxy.cfg': CONFIG, 'inside:/etc/lab/haproxy.cfg': CONFIG},
  setup: [['guest', 'ip link add v-inside-1 type veth peer name eth1 netns inside 2>/dev/null; ip link set v-inside-1 master br-front up'],
    ['inside', 'ip link set eth1 up; ip addr add 10.0.1.3/24 dev eth1'], quiet('lb2', ADDRESS), quiet('inside', ADDRESS),
    ['lb', `ip addr add ${ADDRESS}/32 dev eth0`], table('lb', 'rr', ['10.0.1.2', '10.0.1.3'], ADDRESS), ['lb2', START], ...(off ? [] : [['inside', START]])],
  ready: ['visitor', `curl -s -m 1 http://${ADDRESS}/ | grep hello`],
});

mountLesson({
  right: 'B',
  example: {
    scene: scene(false),
    hosts: ['visitor', 'lb', 'lb2', 'inside'],
    chips: [RUN, 'ipvsadm -Ln', 'ipvsadm -Ln --stats', 'cat /etc/lab/haproxy.cfg'],
    run: {
      on: 'visitor', command: RUN,
      shows: /^(?=[\s\S]*web1)(?=[\s\S]*web2)(?=[\s\S]*web3)(?:hello from web\d\nthrough (lb2|inside)\n)(?:hello from web\d\nthrough \1\n){5}\s*$/,
      after({text}) {
        const name = /through (\w+)/.exec(text)?.[1];
        return name ? {text: `In your run, lb chose the HAProxy on ${name}. Run it again, and lb chooses the other one.`} : {};
      },
    },
  },
  fix: {
    scene: scene(true),
    hosts: ['lb', 'lb2', 'inside', 'visitor'],
    chips: ['ipvsadm -Ln', 'ss -ltn', RUN],
    async check({on, visitors, wrong}) {
      const {how, servers} = await tableOf(on, 'lb');
      if (!how || !servers.includes('10.0.1.2')) return '<p>lb no longer passes visitors on to lb2, whose HAProxy works. Choose <strong>Reset</strong>, and try again.</p>';
      if (/:80\s/.test((await on('inside', 'ss -ltn')).text)) return '<p>HAProxy runs on inside again. It has to stay off for the repair. Choose <strong>Reset</strong>, and look at the layer in front of it.</p>';
      if (servers.includes('10.0.1.3')) return wrong ? '<p>The kernel on lb does not check whether anyone listens. Look at its table:</p><pre class="code-block">ipvsadm -Ln</pre><p>Which of the two addresses belongs to inside?</p>'
        : '<p>Every second visitor still gets no answer. A fault in one of three web servers would hit every third. Which layer chooses between two?</p>';
      const list = (await visitors(9, 30000)).slice(1);
      return list.length < 8 || list.some(v => v.code !== '200') ? '<p>lb leaves inside out now, but some visitors still get no page. Choose <strong>Check</strong> once more, or <strong>Reset</strong>.</p>' : null;
    },
    answer: `<p>The kernel on lb still sends every second connection to inside, 10.0.1.3. Run this on lb:</p><pre class="code-block">ipvsadm -d -t ${ADDRESS}:80 -r 10.0.1.3</pre><p>Then choose <strong>Check</strong>.</p>`,
    passed: 'The first layer sends every visitor to the HAProxy on lb2, which still uses all three web servers. At a real site, a program such as keepalived checks the second layer, and takes a balancer that is off out of the table by itself.',
  },
});
