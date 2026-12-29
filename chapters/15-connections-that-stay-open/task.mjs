// The chapter's task: a queue with a primary (web3) and two copies. Two faults: a check that asks and does not look at the
// answer, and a limit for the client that is too short for a worker that waits.
import { mountTask } from '../../lesson.mjs';
import { copies, file, CHECKED, ROLE, STATE, settled, waitForJob } from './shared.mjs';

const servers = ['web1', 'web2', 'web3'], wait = 'redis-cli -h shop.example blpop jobs 20';

mountTask({
  fix: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': file({queue: {lines: ['balance roundrobin', ...ROLE], servers: CHECKED}}, {client: '5s'})},
      setup: [copies(3)], ready: ['web3', 'redis-cli info replication | grep -q connected_slaves:2'], visitors: false},
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: [wait, 'redis-cli -h shop.example rpush jobs order-1', STATE, 'redis-cli info replication | grep role'],
    file: {},
    async check(tools) {
      const {wrong} = tools, primary = now => now.web3 === 'UP' && now.web1?.startsWith('DOWN') && now.web2?.startsWith('DOWN');
      const now = await settled(tools, 'queue', primary), good = primary(now);
      const missing = servers.filter(name => !now[name]);
      if (missing.length === 3) return '<p>The balancer has no part <code>queue</code> with these servers. Choose <strong>Undo all changes</strong>, and correct only what is wrong.</p>';
      if (missing.length) return `<p>${missing.join(' and ')} ${missing.length > 1 ? 'are' : 'is'} no longer in the list. Tomorrow another server may be the primary. Keep all three, and let the check find out.</p>`;
      if (servers.every(name => now[name].startsWith('DOWN'))) return '<p>No server passes the check now, so no worker gets a connection. Compare what the check expects with what the primary says about its role.</p>';
      if (now.web3.startsWith('DOWN')) return '<p>web3 is the primary, and the balancer does not use it. Which role does the check have to look for?</p>';
      if (!good) return '<p>Some workers still reach a copy, and get an error at once.</p>' + (wrong ? '<p>The check asks each server for its role. Which line would look at the answer? Lesson 15.4 has one.</p>' : '<p>Look at the check in the balancer\'s file: what does it do with the answer?</p>');
      const {client, server, done} = await waitForJob(tools, 'queue'), least = Math.min(client, server);
      if (!done || !least) return '<p>The workers reach the primary now, but one lost its connection within two seconds, or could not connect. A number without a unit counts milliseconds.</p>';
      if (least >= 290) return null;
      return '<p>The workers reach the primary now, but a worker that waits still loses its connection too soon.</p>' + (wrong ? '<p>Look at the time limits in the part <code>defaults</code>. Lesson 15.3 explains them.</p>' : '');
    },
    answer: '<p>The check has to look at the answer. This line belongs below the line that sends the question:</p><pre class="code-block">  tcp-check expect string role:master</pre><p>And the limit for the side of the workers is too short. It should be at least five minutes:</p><pre class="code-block">  timeout client 1h</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'Every worker now reaches the primary, and can wait five minutes for a job.',
  },
  question: {
    accept: /^on-marked-down( shutdown-sessions)?$/,
    replies: [
      [/^on-marked-up/, '<p>That one acts when a server comes back. Its neighbour in the manual is the one you need.</p>'],
      [/^shutdown-sessions$/, '<p>That is what HAProxy should do. Which setting on the server\'s line does it belong to?</p>'],
      [/^shutdown sessions/, '<p>That is the command that you type yourself. Look for a setting in the file, on the server\'s line, that does it each time.</p>'],
      [/^(timeout|option)/, '<p>That is not a setting for a server\'s line. Look in the chapter of the manual about servers, 5.2.</p>'],
    ],
    other: '<p>That is not the setting. Open section 5.2 of the manual, "Server and default-server options", and search it for the word "marked".</p>',
    answer: '<p>The setting is <code>on-marked-down</code>. Its only action is to end the sessions, so the whole line is:</p><pre class="code-block">server web3 10.0.2.13:6379 check on-marked-down shutdown-sessions</pre>',
    right: '<strong>Right.</strong> With <code>on-marked-down</code> and its action <code>shutdown-sessions</code>, HAProxy ends the connections of a server when the check marks it as down.',
  },
});
