// Task 3: the second address is dead, lb2 is missing, and the TTL is too long. nobody has 10.0.1.3.
import { mountTask } from '../../lesson.mjs';
import { scene, record, addresses, ttl, usual, file, ROWS, NO_NAME, shown } from './shared.mjs';

const NAMES = '10.0.1.54';

mountTask({
  fix: {
    scene: scene({records: [record('10.0.1.1', 30), record('10.0.1.3', 30)], cache: true}),
    hosts: ['visitor', 'dns'],
    chips: ['nslookup www.shop.example 10.0.1.54', 'curl -s --connect-timeout 3 http://10.0.1.2/', `tcpdump -vvvnlc 8 src 10.0.1.53 2>/dev/null | grep -o '\\[[0-9a-z]*\\] A [0-9.]*'`],
    rows: ROWS,
    file,
    async check({on, visitors, pause}) {
      const now = await addresses(on, undefined, NAMES), other = now.find(address => !['10.0.1.1', '10.0.1.2'].includes(address));
      if (!now.length) return NO_NAME;
      if (other === '10.0.1.3') return '<p>Some visitors still get an address where nothing answers. Lesson 3.2 is about this.</p>';
      if (other) return `<p>The name server gives the address ${other}, but no balancer has it on the visitors' network. Look at the picture.</p>`;
      if (now.length < 2) return `<p>All visitors reach ${now[0] === '10.0.1.1' ? 'lb' : 'lb2'}. The name needs the addresses of both balancers, as in lesson 3.1.</p>`;
      const seconds = await ttl(on, NAMES);
      if (seconds === null) return '<p>The check did not see an answer of the name server. Choose <strong>Check</strong> once more.</p>';
      if (seconds > 5) return `<p>The addresses are right. But a cache may keep them for ${seconds} seconds, so the next change would take up to that long. Look at every line of the name. Lesson 3.3 is about this.</p>`;
      for (let left = await ttl(on, '10.0.1.53'), i = 0; left > seconds && i < 3; left = await ttl(on, '10.0.1.53'), i++) await pause((left + 0.5) * 1000);
      const list = (await visitors(9, 40000)).slice(3);
      return list.length === 6 && list.every(usual) && ROWS.every(name => list.some(v => v.server === name)) ? null
        : '<p>The file is right now, but a visitor still waited. Choose <strong>Check</strong> once more.</p>';
    },
    answer: `<p>The name needs these two lines, and no other:</p>${shown(record('10.0.1.1', 5), record('10.0.1.2', 5))}<p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>`,
    passed: 'The visitors spread over lb and lb2, and nobody waits. The next change of the name reaches every visitor within 5 seconds.',
  },
  question: {
    accept: /^(--)?local-ttl(=.*)?$|^-t$/,
    replies: [
      [/^(--)?(max|min)-(cache-)?ttl/, '<p>This option sets a limit for the TTL of answers from other name servers. Which option gives a TTL to the lines in this file?</p>'],
      [/^(--)?(auth|neg|dhcp)-ttl/, '<p>This option is for another kind of answer. Search the page for <code>host-record</code>, and read the end of its description.</p>'],
      [/^(--)?host-record/, '<p>That is the option of a single line. The end of its description names the option that holds when a line has no TTL.</p>'],
    ],
    other: '<p>That is not it. Search the page for <code>host-record</code>, and read the last paragraph of its description. It names the option.</p>',
    answer: '<p>The option is <code>local-ttl</code>. For five seconds, the file would have this line:</p><pre class="code-block">local-ttl=5</pre>',
    right: '<strong>Right.</strong> The option <code>local-ttl</code> gives a TTL to every line without its own. Without this option such a line has the TTL 0: caches do not keep the answer.',
  },
});
