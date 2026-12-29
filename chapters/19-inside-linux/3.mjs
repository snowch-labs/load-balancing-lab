// 19.3 Nobody checks the servers. web2 stops, and the rule goes on sending every third connection there. In the part to fix,
// web3 is off as a machine. Taking its line out is not enough: the counter still gives 2, and those visitors wait 1 s longer (shared.mjs).
import { mountLesson } from '../../lesson.mjs';
import { PATH, rules, file, service, next, good, late, lateHint } from './shared.mjs';

const since = list => list.slice(list.findIndex(v => v.code !== '200') >>> 0);

mountLesson({
  right: 'B',
  example: {
    scene: {balancer: false, files: {['lb:' + PATH]: rules()}, setup: service, visitors: {to: '10.0.9.1'}},
    hosts: ['web2', 'lb', 'visitor', 'web1', 'web3'],
    chips: ['nginx', 'nginx -s stop', 'curl -s http://10.0.9.1/', 'nft list ruleset', 'ss -ltn'],
    run: {
      on: 'web2', command: 'nginx -s stop', note: 'web2 stops now.', before: 6,
      // Counted from the first refusal: on a slow machine the stop itself takes a few visitors.
      until: list => since(list).length >= 18,
      after({list: all}) {
        const list = since(all), errors = list.filter(v => v.code !== '200').length;
        return {text: `In your run, ${errors} of the ${list.length} visitors got no page, from the first refusal on.`,
          odd: errors < list.length / 4 || errors > list.length / 2 ? 'This run was unusual: it should be about a third of the visitors. Choose Run to see it again.' : ''};
      },
    },
  },
  fix: {
    scene: {balancer: false, files: {['lb:' + PATH]: rules()}, setup: [...service, ['web3', 'ip link set eth0 down']], visitors: {to: '10.0.9.1'}},
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: ['nft list ruleset', 'curl -s http://10.0.9.1/'],
    file,
    async check({visitors, on, wrong}) {
      const list = await next(visitors), seen = new Set(list.map(v => v.server));
      if (seen.has('web3')) return '<p>web3 is on again. It should stay off for the repair: choose <strong>Reset</strong>, and change only the rule.</p>';
      const rule = (await on('lb', 'nft list ruleset')).text;
      if (late(list, rule) && !/10\.0\.2\.13/.test(rule)) return `<p>web3 is out of the map. ${lateHint}${wrong ? ' How many servers are left, and how many numbers do they need?' : ''}</p>`;
      if (good(list) && seen.size === 2) return null;
      if (good(list)) return '<p>Every visitor gets a page, but from one server only. Both web1 and web2 work, so both belong in the map.</p>';
      if (/10\.0\.2\.13/.test(rule)) return '<p>Some visitors still get no page. The kernel sends them to web3, because the rule says so. Look at step 3 again: what does each number in the rule do?</p>';
      return '<p>Some visitors still get no page. The counter begins at 0: does each number that it gives have a server that works?</p>';
    },
    answer: '<p>Two servers are left, so the counter should give only 0 and 1, and the map needs only these two numbers:</p><pre class="code-block">numgen inc mod 2 map {\n  0 : 10.0.2.11 . 80,\n  1 : 10.0.2.12 . 80\n}</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The rule sends nobody to web3 now, and every visitor gets a page. When web3 is back, it gets no visitors until somebody puts it into the rule again.',
  },
});
