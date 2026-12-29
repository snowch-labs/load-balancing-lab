// 5.5 One page that everybody wants. All servers are a little slow, so that six requests are really there at the same time.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { counted, crowdFor, rush, samePages, show, slow, stripTitle, threeServers } from './shared.mjs';

const setup = ['web1', 'web2', 'web3'].map(name => slow(name, 300)), hash = 'hash-type consistent';

mountLesson({
  right: 'C',
  example: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': shop({}, {balance: 'uri', backend: [hash]})}, setup, visitors: false},
    hosts: ['visitor', 'lb'],
    chips: [rush('/sale'), rush('/hats'), show('5,6')],
    run: {on: 'visitor', command: rush('/sale'), shows: /60 hello from web1/},
  },
  fix: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': shop({}, {balance: 'uri', backend: [hash, 'hash-balance-factor 300']})}, setup,
      after: [crowdFor('/sale', 0.1)], visitors: {path: '/sale', gap: 0.1}},
    hosts: ['visitor', 'lb'],
    chips: [rush('/sale'), rush('/hats'), show('5,6')],
    file: {},
    async check(tools) {
      const hint = await threeServers(tools);
      if (hint) return hint;
      // The visitors of the row stop for a moment: they would fill web1, and then pages that few people want go elsewhere too.
      const crowd = signal => tools.on('visitor', `killall -${signal} visitors`);
      await crowd('STOP');
      try {
        await tools.pause(600);
        const got = counted((await tools.on('visitor', rush('/sale'))).text), most = Math.max(...Object.values(got));
        if (got.web1 + got.web2 + got.web3 < 60) return '<p>Some requests got no page. Choose <strong>Check</strong> once more.</p>';
        if (!await samePages(tools.on)) return '<p>The visitors are shared now, but every page comes from several servers, also one that few people want. Let the address choose the server again, and change only the limit.</p>';
        if (most <= 48) return null;
        const factor = +(/^\s*hash-balance-factor\s+(\d+)/m.exec(tools.text)?.[1] ?? 0), one = `<p>One server still sent the page ${most} of 60 times. `;
        if (!/^\s*hash-type\s+consistent/m.test(tools.text)) return one + 'The limit works only with a consistent hash. Put that line back.</p>';
        if (!factor) return one + 'There is no limit now. Put the line with the limit back, with another number.</p>';
        return one + (tools.wrong ? `With ${factor}, a server may have ${factor / 100} times the average. The average is two requests here. How many of the six is that?</p>` : 'Its limit is too high to stop it. What does the number say?</p>');
      } finally { await crowd('CONT'); }
    },
    answer: '<p>With 300, one server may have three times the average. On three servers, that is all of the work, so the limit does nothing. A smaller number does, for example:</p><pre class="code-block">  hash-balance-factor 150</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The limit now works: when web1 has too many requests for the popular page, another server helps. A page that few people want still comes from one server.',
  },
});
stripTitle('Six visitors at the same time, all for /sale. The newest page is on the right.');
