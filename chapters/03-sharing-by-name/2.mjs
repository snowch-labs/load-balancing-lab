// 3.2 One address is dead. lb2 is cut off right after a visitor of its own, so the next one reaches lb, and the one after that waits.
import { mountLesson } from '../../lesson.mjs';
import { scene, record, addresses, usual, file, ROWS, NO_NAME, shown } from './shared.mjs';

const records = [record('10.0.1.1'), record('10.0.1.2')], slow = v => v.code === '200' && v.ms >= 2000;

mountLesson({
  right: 'C',
  example: {
    scene: scene({records}),
    hosts: ['lb2', 'visitor', 'dns', 'lb'],
    chips: ['ip link set eth0 up', 'ip link set eth0 down', 'kill $(cat /run/haproxy.pid)', 'nslookup www.shop.example'],
    rows: ROWS,
    run: {
      on: 'lb2', command: 'ip link set eth0 down', note: 'lb2 is cut off now.',
      before: list => list.length >= 4 && list.at(-1).server === 'lb2' && list.at(-2).server === 'lb',
      until: list => list.filter(slow).length >= 3 && !slow(list.at(-1)),
      after({list}) {
        const waited = list.filter(slow), errors = list.filter(v => v.code !== '200').length;
        return {text: waited.length ? `In your run, ${waited.length} of ${list.length} visitors waited for their page, the longest ${(Math.max(...waited.map(v => v.ms)) / 1000).toFixed(1)} seconds.` : '',
          odd: errors ? 'This run was unusual: a visitor was just talking to lb2 when it was cut off, and got an error. Choose Run to see it again.'
            : waited.length < 2 ? 'This run was unusual: too few visitors tried lb2. Choose Run to see it again.' : ''};
      },
    },
  },
  fix: {
    scene: scene({records, after: [['lb', 'ip link set eth0 down']]}),
    hosts: ['visitor', 'dns', 'lb', 'lb2'],
    chips: ['curl -s --connect-timeout 3 http://10.0.1.1/', 'curl -s --connect-timeout 3 http://10.0.1.2/', 'nslookup www.shop.example'],
    rows: ROWS,
    file,
    async check({on, visitors, wrong}) {
      if (/<[^>]*\bUP\b/.test((await on('lb', 'ip link show eth0')).text)) return '<p>The balancer that was away is connected again, but it should stay away for the repair. Choose <strong>Reset</strong>, and change only the name server\'s file.</p>';
      const now = await addresses(on);
      if (!now.length) return NO_NAME;
      const dead = now.find(address => address !== '10.0.1.2');
      if (!now.includes('10.0.1.2')) return '<p>Now no visitor gets a page: the only address left is one where nothing answers. You took out the balancer that works.</p>';
      if (dead) return wrong ? '<p>Which balancer has answered none of the visitors? Its address is still in the name server\'s file.</p>'
        : '<p>The name server still gives an address where nothing answers, so some visitors wait there. Which of the two is it?</p>';
      const list = (await visitors(9, 40000)).slice(3);
      return list.length === 6 && list.every(usual) ? null : '<p>The name has only the right address now, but a visitor still waited. Choose <strong>Check</strong> once more.</p>';
    },
    answer: `<p>All pages came from lb2, so lb is the balancer that is away. Delete the line with its address:</p>${shown(records[0])}<p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>`,
    passed: 'Every visitor now goes straight to lb2. But somebody had to notice the fault and change the name, and has to change it again when lb comes back.',
  },
});
