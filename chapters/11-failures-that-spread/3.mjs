// 11.3 Stop asking a server that fails. Checks come every ten seconds, so they need 20 to 30 seconds to find a fault. The
// visitors' own answers show it after three errors. In the fix a page that is broken on every server takes all of them out.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { steady, servers, reloadServers, stat } from './shared.mjs';

const file = limit => shop({}, {backend: ['option httpchk GET /', 'default-server inter 10s', 'default-server observe layer7', `default-server error-limit ${limit}`, 'default-server on-error mark-down']});
const visitors = steady(400, 5, '/offer');
const errors = list => list.filter(v => v.code !== '200');

mountLesson({
  right: 'B',
  example: {
    scene: {files: {...servers(), 'lb:/etc/haproxy/haproxy.cfg': file(3)}, setup: reloadServers},
    hosts: ['web2', 'lb', 'web1', 'web3', 'visitor'],
    chips: [stat, 'rm /srv/index.html', 'echo hello from web2 > /srv/index.html', 'curl -si http://10.0.2.12/'],
    run: {
      on: 'web2', command: 'rm /srv/index.html', note: 'web2 begins to fail.',
      before: list => list.length >= 6 && list.slice(-6).every(v => v.code === '200'),
      until: list => errors(list).length > 0 && list.length - list.findLastIndex(v => v.code !== '200') > 7,
      after({list}) {
        const n = errors(list).length;
        return n === 3 ? {text: 'In your run, three visitors got an error, and the visitors after them all got a page.'}
          : {odd: `This run was unusual: ${n} visitors got an error. Choose Run to see it again.`};
      },
    },
  },
  fix: {
    scene: {files: {...visitors.files, ...servers({extra: '    location = /offer { return 500; }\n'}), 'lb:/etc/haproxy/haproxy.cfg': file(1)}, setup: reloadServers, after: [visitors.start], visitors: null},
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: [stat, 'curl -si http://shop.example/', 'curl -si http://shop.example/offer'],
    file: {},
    async check({on, stat, visitors, pause, wrong}) {
      const up = async () => { const now = await stat('servers'); return ['web1', 'web2', 'web3'].filter(name => now[name]?.startsWith('UP')); };
      const now = await stat('servers');
      if (!now.web1 || !now.web2 || !now.web3) return '<p>All three servers belong in the list. Put the missing line back, or choose <strong>Reset</strong>.</p>';
      if (Object.values(now).includes('no check')) return '<p>A server has lost its <code>check</code>. The balancer watches the answers only of servers that it checks.</p>';
      // The broken page alone: no server may go out, so nobody may get 503.
      const list = (await visitors(20, 40000)).slice(3);
      if (list.some(v => v.code === '503') || (await up()).length < 3) return wrong ? '<p>A server went out of use because of the broken page. Each server gets good requests between two bad ones. How many errors in a row should the balancer accept, so that one bad page is not enough?</p>'
        : '<p>A server went out of use because of the broken page, although its other pages work. Which line says when a server goes out?</p>';
      // Then web3 fails for every page: it has to go out after a few errors, long before three slow checks have failed.
      await on('web3', 'mv /srv/index.html /srv/gone');
      const met = await visitors(list => list.filter(v => v.code !== '200').length >= 12, 9500), out = !(await up()).includes('web3');
      await on('web3', 'mv /srv/gone /srv/index.html');
      return out && met.length ? null : '<p>The broken page takes no server out now. But when web3 failed for every page, the balancer went on using it for too long. It should still watch the answers, and take a server out after at most five errors in a row.</p>';
    },
    answer: '<p>With a limit of 1, a single error takes a server out. A few errors in a row are a better sign that the whole server fails:</p><pre class="code-block">  default-server error-limit 3</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The broken page no longer takes servers out. When web3 failed for every page, the balancer still stopped using it after a few errors.',
  },
});
