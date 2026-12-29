// 15.2 A new server gets no work. Six programs hold a connection each, and connect again when it ends (WORKER in shared.mjs).
import { mountLesson } from '../../lesson.mjs';
import { redis, file, workers, WORKER, COUNT, settled } from './shared.mjs';

const scene = servers => ({visitors: false, setup: [redis],
  files: {'lb:/etc/haproxy/haproxy.cfg': file({redis: {lines: ['balance roundrobin'], servers}}), 'visitor:/etc/lab/worker.sh': {text: WORKER, mode: '755'}}});
const open = 'until [ "$(echo "show stat" | socat stdio /run/haproxy.sock | grep redis,FRONTEND | cut -d, -f5)" = 6 ]; do sleep 0.2; done';
const socket = command => `echo "${command}" | socat stdio /run/haproxy.sock`;

mountLesson({
  right: 'B',
  example: {
    scene: {...scene({web1: 'check', web2: 'check', web3: 'check disabled'}), after: [workers], ready: ['lb', open]},
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: [COUNT, socket('shutdown sessions server redis/web1')],
    run: {
      on: 'lb', command: `${socket('enable server redis/web3')}\nsleep 5\n${COUNT}`,
      shows: /web1,3\n.*web2,3\n.*web3,0/,
    },
  },
  fix: {
    scene: {...scene({web1: 'check disabled', web2: 'check', web3: 'check disabled'}), ready: ['lb', open],
      after: [workers, ['lb', `${open}; ${socket('enable server redis/web1; enable server redis/web3')}`]]},
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: [COUNT],
    async check(tools) {
      const {stat, pause, wrong} = tools;
      let now, total;
      // A program whose connection has just ended connects again within a second.
      for (let i = 0; i < 12; i++) {
        now = await stat('redis', {field: 'scur'});
        total = ['web1', 'web2', 'web3'].reduce((sum, name) => sum + Number(now[name] ?? 0), 0);
        if (total >= 6 && now.web1 > 0 && now.web2 > 0 && now.web3 > 0) break;
        await pause(400);
      }
      if (!total) return '<p>No program has a connection now. Choose <strong>Reset</strong>, and try again.</p>';
      const state = await settled(tools, 'redis', now => ['web1', 'web2', 'web3'].every(name => now[name] === 'UP')), off = Object.keys(state).filter(name => state[name] !== 'UP');
      if (off.length) return `<p>The balancer does not use ${off.join(' and ')} now. All three servers should be in use: choose <strong>Reset</strong>, and try again.</p>`;
      if (total < 6) return '<p>Some of the six programs have no connection now. Choose <strong>Reset</strong>, and try again.</p>';
      const none = Object.keys(now).filter(name => !(now[name] > 0));
      if (!none.length) return null;
      return `<p>${none.join(' and ')} still ${none.length > 1 ? 'have' : 'has'} no connection.</p>` + (wrong
        ? '<p>Look at the number of connections of each server. The programs connect again only when their connections end. On which server do they have to end?</p>'
        : '<p>An open connection stays where it is. What makes the programs connect again? Look at step 3.</p>');
    },
    answer: `<p>All six connections are on web2. End them on lb, and the programs connect again, to each server in turn:</p><pre class="code-block">${socket('shutdown sessions server redis/web2')}</pre><p>Then choose <strong>Check</strong>.</p>`,
    passed: 'The six programs connected again, and the balancer gave their new connections to all three servers.',
  },
});
