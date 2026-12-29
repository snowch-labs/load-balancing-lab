// 15.4 Writes to one, reads from several. The part to fix is the other half: reads that must stay away from the primary.
import { mountLesson } from '../../lesson.mjs';
import { copies, file, CHECKED, ROLE, STATE, settled } from './shared.mjs';

const servers = ['web1', 'web2', 'web3'], role = 'redis-cli info replication | grep role';
const linked = 'redis-cli info replication | grep -q connected_slaves:2';
const write = {lines: [...ROLE, 'tcp-check expect string role:master'], servers: CHECKED};

mountLesson({
  right: 'C',
  example: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': file({redis: {lines: ['balance roundrobin'], servers: CHECKED}})}, setup: [copies(1)], ready: ['web1', linked], visitors: false},
    hosts: ['visitor', 'web1', 'web2', 'web3', 'lb'],
    chips: ['redis-cli -h shop.example set price 5', 'redis-cli -h shop.example get price', role],
    run: {
      on: 'visitor', command: 'for i in 1 2 3; do redis-cli -h shop.example set price 5; done',
      shows: /^(?=[\s\S]*^OK$)(?=[\s\S]*READONLY[\s\S]*READONLY)/m,
    },
  },
  fix: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': file({write, read: {port: 6380, lines: ['balance roundrobin'], servers: CHECKED}})}, setup: [copies(1)], ready: ['web1', linked], visitors: false},
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: [STATE, role, 'redis-cli -h shop.example -p 6380 get name'],
    file: {},
    async check(tools) {
      const {on, wrong} = tools, down = text => text?.startsWith('DOWN');
      const reads = now => down(now.web1) && now.web2 === 'UP' && now.web3 === 'UP', writes = now => now.web1 === 'UP' && down(now.web2) && down(now.web3);
      const write = await settled(tools, 'write', writes), read = await settled(tools, 'read', reads);
      const good = reads(read) && writes(write);
      const missing = servers.filter(name => !read[name] || !write[name]);
      if (!Object.keys(read).length || !Object.keys(write).length) return '<p>The balancer needs both parts, <code>write</code> and <code>read</code>. Choose <strong>Undo all changes</strong>, and add only what is missing.</p>';
      if (missing.length) return `<p>${missing.join(' and ')} ${missing.length > 1 ? 'are' : 'is'} no longer in both lists. Tomorrow another server may be the primary, and then this list would be wrong. Keep all three, and let the check find out.</p>`;
      if (good) {
        const answer = await on('visitor', 'redis-cli -h shop.example -p 6380 get name');
        return /web1/.test(answer.text) ? null : '<p>The balancer has the right servers, but a read did not work. Choose <strong>Check</strong> once more.</p>';
      }
      if (write.web1 !== 'UP' || write.web2 === 'UP' || write.web3 === 'UP') return '<p>The part <code>write</code> was right, and now it is not: only the primary may be <code>UP</code> there. Choose <strong>Undo all changes</strong>, and change only the part <code>read</code>.</p>';
      if (servers.every(name => read[name].startsWith('DOWN'))) return `<p>No server passes the check in the part <code>read</code>. ${wrong ? 'Run this on web2, and use the answer word for word:</p><pre class="code-block">' + role + '</pre>' : 'What does a copy answer when it is asked for its role?</p>'}`;
      if (read.web1.startsWith('UP') && read.web2.startsWith('DOWN')) return '<p>Now all reads go to the primary, and none to the copies. The part <code>read</code> needs the servers with the other role.</p>';
      return '<p>The balancer still uses web1, the primary, for reads.</p>' + (wrong ? '<p>Compare the two parts of the file. What does the part <code>write</code> ask each server, and what answer do you need for the part <code>read</code>?</p>' : '<p>In the part <code>read</code>, the check only sees that Redis accepts connections. What should it ask?</p>');
    },
    answer: String.raw`<p>The part <code>read</code> has to ask for the role as well, and expect that of a copy. These lines belong below its line with <code>bind</code>:</p><pre class="code-block">  option tcp-check
  tcp-check send info\ replication\r\n
  tcp-check expect string role:slave</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>`,
    passed: 'Reads now go to web2 and web3, the copies, and writes to web1. When another server becomes the primary, both checks find out.',
  },
});
