// 5.3 The better of two. Chance is not even here: with the weight 1, web3 has the largest part of the ring that random draws
// from, about 45 of 100 (notes.md). So the slow server is web1 in the example, and web3 in the fix, where the change shows best.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { counted, crowdFor, rush, sameWeights, show, slow, stripTitle, threeServers } from './shared.mjs';

mountLesson({
  right: 'B',
  example: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': shop({}, {balance: 'random(2)'})}, setup: [slow('web1', 800)], visitors: false},
    hosts: ['visitor', 'lb'],
    chips: [rush(), show('5,6')],
    run: {
      on: 'visitor', command: rush(), shows: /\b([1-9]|1[0-6]) hello from web1\b/, odd: 'This run was unusual: chance gave web1 more than usual, or nothing at all. Choose Run to see it again.',
      after({text}) {
        const {web1} = counted(text);
        return web1 ? {text: `In your run, web1 got ${web1} of the sixty requests.`} : {};
      },
    },
  },
  fix: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': shop({}, {balance: 'random(1)'})}, setup: [slow('web3', 800)], after: [crowdFor('/', 0.3)], visitors: {gap: 0.3}},
    hosts: ['visitor', 'lb'],
    chips: [rush(), show('5,6')],
    file: {},
    async check(tools) {
      const hint = await threeServers(tools) ?? await sameWeights(tools);
      if (hint) return hint;
      if (!/^\s*balance\s+random\b/m.test(tools.text)) return '<p>The balancer no longer chooses by chance. Keep <code>random</code> in the line, and look at what stands after it.</p>';
      if (/^\s*balance\s+random\(1\)/m.test(tools.text)) return tools.wrong ? '<p>What does the number in brackets say? How many servers does the balancer need to be able to compare?</p>' : '<p>web3 still gets its visitors by chance alone. The balancer does not compare it with another server.</p>';
      const got = counted((await tools.on('visitor', rush('/', 120))).text);
      if (got.web1 + got.web2 + got.web3 < 120) return '<p>Some requests got no page. Choose <strong>Check</strong> once more.</p>';
      return got.web3 > 40 ? `<p>web3 got ${got.web3} of 120 requests in this check. That is a lot for a slow server, but chance can do that. Choose <strong>Check</strong> once more.</p>` : null;
    },
    answer: '<p>The balancer draws only one server, so it has nothing to compare. Let it draw two:</p><pre class="code-block">  balance random(2)</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The balancer now draws more than one server and takes the less busy one. So the slow web3 gets clearly fewer visitors.',
  },
});
stripTitle('Six visitors at the same time. The newest page is on the right.');
