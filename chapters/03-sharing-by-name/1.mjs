// 3.1 One name, several addresses. dnsmasq turns the order of the addresses with each answer, and curl takes the first one.
import { mountLesson } from '../../lesson.mjs';
import { scene, record, addresses, usual, file, ROWS, NO_NAME, shown } from './shared.mjs';

const both = [record('10.0.1.1'), record('10.0.1.2')], TICKETS = 'tickets.shop.example';

mountLesson({
  right: 'B',
  example: {
    scene: scene({records: both, come: false}),
    hosts: ['visitor', 'dns'],
    chips: ['nslookup www.shop.example', 'cat /etc/lab/dnsmasq.conf'],
    run: {on: 'visitor', command: `for i in 1 2 3 4 5 6; do curl -s -o /dev/null -w '%{remote_ip}\\n' http://www.shop.example/; done`,
      shows: /(?:10\.0\.1\.1\s+10\.0\.1\.2\s+){3}|(?:10\.0\.1\.2\s+10\.0\.1\.1\s*){3}/},
  },
  fix: {
    scene: scene({records: [...both, '', record('10.0.1.1', undefined, TICKETS)], name: TICKETS}),
    hosts: ['visitor', 'dns'],
    chips: ['nslookup tickets.shop.example', 'nslookup www.shop.example'],
    rows: ROWS,
    file,
    async check({on, visitors, wrong}) {
      const now = await addresses(on, TICKETS), other = now.find(address => !['10.0.1.1', '10.0.1.2'].includes(address));
      if (!now.length) return NO_NAME;
      if (other) return `<p>The name server gives the address ${other} for this name, but no balancer has it on the visitors' network. Look at the picture for the addresses of lb and lb2.</p>`;
      if (!now.includes('10.0.1.1')) return '<p>The name no longer has the address of lb, so all visitors reach lb2 now. The name needs both addresses.</p>';
      if (!now.includes('10.0.1.2')) return wrong ? '<p>The file has two names. How many lines does each name have?</p>'
        : '<p>The name server gives only one address for <code>tickets.shop.example</code>. Run <code>nslookup</code> for both names, and compare the answers.</p>';
      const list = (await visitors(8, 30000)).slice(2);
      return list.length === 6 && list.every(usual) && ROWS.every(name => list.some(v => v.server === name)) ? null
        : '<p>The name has both addresses now, but not every visitor got a page. Choose <strong>Check</strong> once more.</p>';
    },
    answer: `<p>The name needs a second line, with the address of lb2:</p>${shown(record('10.0.1.2', undefined, TICKETS))}<p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>`,
    passed: 'The name has two addresses now, and its visitors spread over lb and lb2.',
  },
});
