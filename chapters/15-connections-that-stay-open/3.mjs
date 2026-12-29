// 15.3 A quiet connection is cut off. One Redis server, because a job waits on the server that it was sent to.
import { mountLesson } from '../../lesson.mjs';
import { redis, file, waitForJob } from './shared.mjs';

const queue = {queue: {servers: {web1: 'check'}}};
const scene = limits => ({visitors: false, setup: [redis], files: {'lb:/etc/haproxy/haproxy.cfg': file(queue, limits)}});
const wait = 'redis-cli -h shop.example blpop jobs 20';

mountLesson({
  right: 'B',
  example: {
    scene: scene({client: '4s', server: '4s'}),
    hosts: ['visitor', 'lb', 'web1'],
    chips: [wait, 'redis-cli -h shop.example rpush jobs order-18', 'redis-cli -h shop.example llen jobs'],
    run: {
      on: 'visitor', command: `(sleep 8; redis-cli -h shop.example rpush jobs order-17 >/dev/null) &\n${wait}`,
      shows: /Server closed the connection/,
      after: ({seconds}) => ({text: `In your run, the worker lost its connection after about ${Math.max(4, Math.round(seconds()))} seconds.`}),
    },
  },
  fix: {
    scene: scene({client: '1h', server: '5s'}),
    hosts: ['visitor', 'lb', 'web1'],
    chips: [wait, 'redis-cli -h shop.example rpush jobs order-18'],
    file: {},
    async check(tools) {
      const now = await tools.stat('queue');
      if (!now.web1) return '<p>The balancer no longer has web1 in the part <code>queue</code>. Choose <strong>Undo all changes</strong>, and change only the time limits.</p>';
      const {client, server, done} = await waitForJob(tools, 'queue'), least = Math.min(client, server);
      if (!done || !least) return '<p>A worker lost its connection within two seconds, or could not connect. A number without a unit counts milliseconds: write <code>10m</code> for ten minutes.</p>';
      if (least >= 590) return null;
      const about = least < 90 ? 'less than ' + (least < 60 ? 'a minute' : 'two minutes') : `about ${Math.round(least / 60)} minutes`;
      return `<p>The balancer still ends a quiet connection after ${about}.</p>` + (tools.wrong
        ? `<p>It has a limit for each side. The one that is too short now is for the side of the <strong>${client < server ? 'client' : 'server'}</strong>.</p>`
        : '<p>While the worker waits, both sides of the balancer are quiet: the side of the worker, and the side of Redis.</p>');
    },
    answer: '<p>The limit for the client is long enough, but Redis is just as quiet while the worker waits. The line should be:</p><pre class="code-block">  timeout server 1h</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'A worker can now wait for more than ten minutes, because neither side of the balancer ends the quiet connection.',
  },
});
