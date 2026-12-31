// 10.1 The average hides the slow ones. In the example web3 needs 1 s for every page. In the part to fix, web1 needs 0.3 s for every
// page, and web2 1 s for one page in five: so web1 has the higher average (0.3 against 0.2 s), and web2 the slow visitors.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { slow, read, asked, used, noBalancer } from './shared.mjs';

const RUN = "ab -S -n 60 -c 3 http://shop.example/ | grep -E 'min|Total:|%'";
const measure = address => `ab -S -n 40 -c 2 http://${address}/ | grep -E 'min|Total:|%'`;

mountLesson({
  right: 'C',
  example: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': shop(), 'web3:/etc/nginx/nginx.conf': slow({seconds: 1})}, setup: [['web3', 'nginx -s reload']], visitors: false},
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: ['curl http://shop.example/', RUN],
    run: {
      on: 'visitor', command: RUN, shows: /^ 100%\s+\d+/m,
      after({text}) {
        const {average, within} = read(text);
        // The four lines that step 3 explains, from this run.
        const lines = text.split('\n').filter(line => /^\s+min\s+avg\s+max|^Total:|^\s*(50|95)%/.test(line)).join('\n');
        return {text: `In your run the average was ${average} ms, but half of the visitors had their page within ${within(50)} ms, and the slowest waited ${within(100)} ms. These are four lines of it:`,
          lines,
          odd: within(50) < average && within(95) > 2 * average ? '' : 'This run was unusual: your device may have been busy. Choose Run to see it again.'};
      },
    },
  },
  fix: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': shop(), 'web1:/etc/nginx/nginx.conf': slow({seconds: 0.3}), 'web2:/etc/nginx/nginx.conf': slow({often: 1})},
      setup: [['web1', 'nginx -s reload'], ['web2', 'nginx -s reload']], visitors: false},
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: [measure('10.0.2.11'), measure('10.0.2.12'), measure('10.0.2.13')],
    file: {},
    async check({on, wrong}) {
      const now = used(await asked(on));
      if (!Object.keys(now).length) return noBalancer;
      if (now[12] && now[11] && now[13]) return wrong ? '<p>Some visitors still wait for a whole second. Compare the 95% lines of the three servers. Which one goes up to a second?</p>'
        : '<p>All three servers still get visitors, so some visitors still wait for a whole second. Measure each server on lb, and look at more than the average.</p>';
      if (now[12]) return `<p>${now[11] ? 'web3 answers every visitor quickly' : 'web1 has the highest average, but none of its visitors waits for a second'}. The bad server is still in use. Choose <strong>Undo all changes</strong>, and compare the 95% lines.</p>`;
      if (!now[11] || !now[13]) return '<p>The bad server is out, but so is a good one. Two servers should stay in the list.</p>';
      const seen = read((await on('visitor', 'ab -S -n 40 -c 2 http://shop.example/')).text);
      return seen.done === 40 && !seen.errors && seen.within(95) < 900 ? null : '<p>The right servers are in the list, but some visitors still had to wait long. Your device may have been busy: choose <strong>Check</strong> once more.</p>';
    },
    answer: '<p>The bad server is web2. Its average is lower than that of web1, but its 95% line is about 1000 ms, and that of web1 only about 350 ms. Delete this line from the file:</p><pre class="code-block">  server web2 10.0.2.12:80 check</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'web2 made one visitor in five wait for a second, although its average was lower than that of web1. Now the balancer uses only web1 and web3, and nobody waits that long.',
  },
});
