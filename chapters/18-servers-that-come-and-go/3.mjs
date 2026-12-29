// 18.3 What Kubernetes does. The part that Kubernetes' readiness probe has is played by a shell script on dns, which writes the
// name server's list. In the part to fix it asks a page that only says that the web server runs.
import { mountLesson } from '../../lesson.mjs';
import { readyShop, untilUp, places, LIST, RESTART } from './shared.mjs';

const start = 'nginx\nsleep 10\ntouch /srv/ready\n';

mountLesson({
  right: 'C',
  example: {
    scene: {...readyShop({ready: [1, 2], stopped: [3], files: {'web3:/etc/lab/start': start}}), ready: ['lb', untilUp(2)]},
    hosts: ['web3', 'dns', 'lb', 'visitor', 'web1', 'web2'],
    chips: ['curl -i http://10.0.2.13/ready', 'rm /srv/ready', 'touch /srv/ready', `cat ${LIST}`, 'cat /etc/lab/keeper', places],
    run: {
      on: 'web3', command: 'sh /etc/lab/start', note: 'web3 starts now.',
      until: (list, seconds) => seconds > 10 && list.filter(v => v.server === 'web3').length > 2,
      after({list}) {
        const errors = list.filter(v => v.code !== '200').length, before = list.findIndex(v => v.server === 'web3');
        if (before < 0) return {odd: 'This run was unusual: web3 did not come on the list in time. Choose Run to see it again.'};
        return {text: `In your run, ${before} visitors came before web3 was ready, and web1 and web2 served them.`,
          odd: errors ? 'This run was unusual: a visitor got an error. Choose Run to see it again.' : ''};
      },
    },
  },
  fix: {
    scene: {...readyShop({ready: [1, 2], page: 'loaded', asks: 'alive', alive: true}), ready: ['lb', untilUp(3)]},
    hosts: ['dns', 'lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: ['curl -i http://10.0.2.13/alive', 'curl -i http://10.0.2.13/loaded', `cat ${LIST}`],
    file: {host: 'dns', path: '/etc/lab/keeper', name: 'list keeper', test: 'sh -n /etc/lab/keeper', reload: RESTART},
    async check({on, visitors, pause, wrong}) {
      await on('web3', 'rm -f /srv/loaded');
      const listed = async () => (await on('dns', `cat ${LIST}`)).text, has = (text, n) => text.includes(`10.0.2.1${n} `);
      let now = '';
      for (let i = 0; i < 24; i++) { now = await listed(); if (has(now, 1) && has(now, 2) && !has(now, 3)) break; await pause(250); }
      if (!has(now, 1) || !has(now, 2)) return '<p>web1 and web2 are ready, but they are not both on the list. Ask a server yourself for the page that the list keeper asks for: open <strong>Terminals</strong> below the visitors, and use <code>curl</code>.</p>';
      if (has(now, 3)) return wrong ? '<p>web3 is on the list, and it is still loading. For which page does the list keeper ask, and what does web3 answer there? Compare the two pages in the terminal.</p>'
        : '<p>web3 is still loading, but it is on the list. What does the answer to the list keeper really say about web3?</p>';
      await pause(2500);        // the balancer reads the list, and a visitor who is with web3 leaves
      const early = (await visitors(8, 30000)).slice(2);
      if (early.length < 6 || early.some(v => v.code !== '200')) return '<p>web3 is off the list, but some visitors still get an error. Choose <strong>Check</strong> once more.</p>';
      await on('web3', 'touch /srv/loaded');
      const later = await visitors(list => list.at(-1).server === 'web3', 15000);
      return later.at(-1)?.server === 'web3' ? null : '<p>No visitor gets an error now. But web3 has loaded its prices, and it still gets no visitors. The list keeper has to go on asking web3.</p>';
    },
    answer: '<p>The list keeper asks for <code>/alive</code>, and web3 answers there as soon as its web server runs. It should ask for the page that waits for the prices:</p><pre class="code-block">page=/loaded</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'While web3 was loading, it was not on the list, and every visitor got a page. When it had loaded its prices, it came on the list and got visitors.',
  },
});
