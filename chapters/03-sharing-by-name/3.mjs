// 3.3 A change takes time. dns runs two name servers: the shop's on 10.0.1.54, and a cache on 10.0.1.53 that all visitors ask.
// The run starts from a fresh scene, so that the cache has asked only some seconds before the change.
import { mountLesson } from '../../lesson.mjs';
import { scene, record, addresses, ttl, file, FILE, ROWS, NO_NAME, shown } from './shared.mjs';

let followed = null;
const OLD = 40, SOON = 5, NAMES = '10.0.1.54';

mountLesson({
  right: 'B',
  example: {
    scene: scene({records: [record('10.0.1.1', 20)], cache: true}),
    hosts: ['visitor', 'dns'],
    chips: [`tcpdump -vvvnlc 8 src 10.0.1.53 2>/dev/null | grep -o '\\[[0-9a-z]*\\] A [0-9.]*'`, 'nslookup www.shop.example 10.0.1.53', 'nslookup www.shop.example 10.0.1.54'],
    rows: ROWS,
    run: {
      on: 'dns', command: `sed -i 's/10.0.1.1,/10.0.1.2,/' ${FILE}; /etc/lab/restart`, note: 'The address is changed now.',
      fresh: true, before: 4,
      until(list, seconds) {
        if (list.length === 1) followed = null;
        if (followed === null && list.at(-1).server === 'lb2') followed = seconds;
        return list.length > 6 && list.slice(-6).every(v => v.server === 'lb2');
      },
      after({list}) {
        if (followed === null) return {odd: 'This run was unusual: no visitor reached lb2. Choose Run to see it again.'};
        return {text: `In your run, the visitors went on to lb for ${Math.round(followed)} seconds after the change.`,
          odd: list[0].server === 'lb2' ? 'This run was unusual: the cache asked again just at the change. Choose Run to see it again.' : ''};
      },
    },
  },
  fix: {
    scene: scene({records: [record('10.0.1.1', OLD)], cache: true}),
    hosts: ['visitor', 'dns'],
    chips: [`tcpdump -vvvnlc 8 src 10.0.1.53 2>/dev/null | grep -o '\\[[0-9a-z]*\\] A [0-9.]*'`, 'nslookup www.shop.example 10.0.1.54'],
    rows: ROWS,
    file,
    word: 'Ready for the move.',
    notYet: 'Not ready yet.',
    async check({on, visitors, pause, wrong}) {
      const now = await addresses(on, undefined, NAMES);
      if (!now.length) return NO_NAME;
      if (now.some(address => address !== '10.0.1.1')) return '<p>The move is next week, so the name should still have only the address of lb. If it changes today, visitors can go to the old address for up to 40 seconds. Put the address back, and prepare the name first.</p>';
      const seconds = await ttl(on, NAMES);
      if (seconds === null) return '<p>The check did not see an answer of the name server. Choose <strong>Check</strong> once more.</p>';
      if (seconds > SOON) return `<p>A cache may still keep the address for ${seconds} seconds. ` + (wrong ? `Which number in the line with <code>host-record</code> says so?</p>` : 'After the change, visitors would go to the old address for up to that long.</p>');
      // The old answer has to leave the cache first, as in a real move.
      for (let left = await ttl(on, '10.0.1.53'), i = 0; left > seconds && i < 3; left = await ttl(on, '10.0.1.53'), i++) await pause((left + 0.5) * 1000);
      await on('dns', `cp ${FILE} /etc/lab/kept; sed -i 's/10\\.0\\.1\\.1\\b/10.0.1.2/' ${FILE}; /etc/lab/restart`);
      const list = await visitors(list => list.at(-1).server === 'lb2', (SOON + 4) * 1000);
      await on('dns', `cp /etc/lab/kept ${FILE}; /etc/lab/restart`);
      return list.at(-1)?.server === 'lb2' ? null : '<p>The check moved the name to lb2, but the visitors did not follow in time. Choose <strong>Check</strong> once more.</p>';
    },
    answer: `<p>The last number in the line is the TTL. Make it 5 or less:</p>${shown(record('10.0.1.1', SOON))}<p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>`,
    passed: 'The check moved the name to lb2, the visitors followed within 5 seconds, and the check moved it back. The cache first had to drop the answer that it could keep for 40 seconds. So lower the TTL at least one old TTL before a move, and raise it again afterwards: with a low TTL, caches ask much more often.',
  },
});
