// 5.2 Fewest connections. The run shows the old way, in turn, so that the fix is the first use of leastconn. The numbers of
// requests hold at any speed; how long the sixty take does not (notes.md), so the text does not promise a gain in time.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { counted, crowdFor, rush, sameWeights, show, slow, stripTitle, threeServers } from './shared.mjs';

mountLesson({
  right: 'B',
  example: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': shop()}, setup: [slow('web3', 800)], visitors: false},
    hosts: ['visitor', 'lb'],
    chips: [rush(), show('5,6')],
    run: {
      on: 'visitor', command: rush(), shows: /20 hello from web1\s+20 hello from web2\s+20 hello from web3/,
      async after({stat}) {
        const most = await stat('servers', {field: 'smax'});
        return +most.web3 > 1 ? {text: `In your run, up to ${most.web3} of the six visitors were waiting at web3 at the same time.`} : {};
      },
    },
  },
  fix: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': shop()}, setup: [slow('web2', 800)], after: [crowdFor('/', 0.3)], visitors: {gap: 0.3}},
    hosts: ['visitor', 'lb'],
    chips: [rush(), show('5,6')],
    file: {},
    async check(tools) {
      const hint = await threeServers(tools) ?? await sameWeights(tools);
      if (hint) return hint;
      const got = counted((await tools.on('visitor', rush())).text);
      if (got.web1 + got.web2 + got.web3 < 60) return '<p>Some requests got no page. Choose <strong>Check</strong> once more.</p>';
      if (got.web2 > 14) return `<p>web2 got ${got.web2} of 60 requests in this check. ` + (tools.wrong ? 'Look at the line that begins with <code>balance</code>. Which word there makes the balancer look at open connections?</p>' : 'The balancer still does not look at how busy a server is.</p>');
      return Math.min(got.web1, got.web3) < 10 ? `<p>web2 gets few requests now, but the other two do not share the work: web1 got ${got.web1} and web3 got ${got.web3}. Choose a way that uses both.</p>` : null;
    },
    answer: '<p>The balancer takes the servers in turn. This line makes it choose the one with the fewest open connections:</p><pre class="code-block">  balance leastconn</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The balancer now looks at how busy its servers are, so the slow web2 gets clearly fewer visitors. If another server becomes slow, nobody has to change the file.',
  },
});
stripTitle('Six visitors at the same time. The newest page is on the right.');
