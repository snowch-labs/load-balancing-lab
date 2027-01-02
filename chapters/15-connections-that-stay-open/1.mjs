// 15.1 One connection, many commands. In the part to fix the balancer is right, and the program that uses it is not.
import { mountLesson } from '../../lesson.mjs';
import { redis, file, CHECKED, COUNT, settled } from './shared.mjs';

// Three separate runs, three connections: the command that step 3 asks the learner to tap.
const THREE = 'for i in 1 2 3; do redis-cli -h shop.example get name; done';
const balancer = {'lb:/etc/haproxy/haproxy.cfg': file({redis: {lines: ['balance roundrobin'], servers: CHECKED}})};
const calls = 'redis-cli info commandstats | grep get:', servers = ['web1', 'web2', 'web3'];
const program = `# Looks up prices, all day long.
# The & at the end of a worker's
# line lets the next line start.
redis-cli -h shop.example -r -1 -i 0.5 get price &
`;
const restart = `pkill -f workers.sh
pkill redis-cli
setsid sh /etc/lab/workers.sh </dev/null >/dev/null 2>&1 &
`;

mountLesson({
  right: 'B',
  example: {
    scene: {files: balancer, setup: [redis], visitors: false},
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: ['redis-cli -h shop.example get name', 'redis-cli -h shop.example -r 6 get name', THREE, COUNT],
    run: {
      on: 'visitor', command: 'redis-cli -h shop.example -r 6 get name',
      shows: /^("web\d")\n(?:\1\n){5}/,
      after: ({text}) => ({text: `In your run, all six answers came from ${/web\d/.exec(text)?.[0] ?? 'one server'}.`}),
    },
  },
  fix: {
    scene: {files: {...balancer, 'visitor:/etc/lab/workers.sh': program, 'visitor:/etc/lab/restart.sh': restart}, setup: [redis], after: [['visitor', 'sh /etc/lab/restart.sh']], visitors: false},
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: [COUNT, calls],
    file: {host: 'visitor', path: '/etc/lab/workers.sh', name: 'program', test: 'sh -n /etc/lab/workers.sh', reload: 'sh /etc/lab/restart.sh'},
    async check(tools) {
      const {on, pause, wrong} = tools, up = now => servers.every(name => now[name] === 'UP'), state = await settled(tools, 'redis', up);
      if (!up(state)) return '<p>Not all three servers are in use by the balancer. The fault is in the program, so leave the servers and the balancer as they are: choose <strong>Reset</strong>.</p>';
      const count = async () => { const list = []; for (const name of servers) list.push(+(/calls=(\d+)/.exec((await on(name, calls)).text)?.[1] ?? 0)); return list; };
      await pause(1500);
      const before = await count();
      let idle;
      for (let i = 0; i < 3 && idle?.length !== 0; i++) {
        await pause(2000);
        const after = await count();
        idle = servers.filter((_, i) => after[i] <= before[i]);
      }
      if (!idle.length) return null;
      if (idle.length === 3) return '<p>No server gets any commands now, so the program does not run. Choose <strong>Test the file</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
      return `<p>${idle.join(' and ')} still ${idle.length > 1 ? 'get' : 'gets'} no commands.</p>` + (wrong
        ? '<p>Each worker keeps one connection, and that connection stays on one server. How many workers does the program start? Each worker\'s line needs the <code>&amp;</code> at its end: without it, the lines below wait for ever.</p>'
        : '<p>The balancer picks a server once for each connection. How many connections does the program open?</p>');
    },
    answer: '<p>The program starts one worker, so it has one connection, and that stays on one server. Start three workers:</p><pre class="code-block">redis-cli -h shop.example -r -1 -i 0.5 get price &amp;\nredis-cli -h shop.example -r -1 -i 0.5 get price &amp;\nredis-cli -h shop.example -r -1 -i 0.5 get price &amp;</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The program now opens several connections, and the balancer picked a server for each. All three servers do some of the work.',
  },
});
