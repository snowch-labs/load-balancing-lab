// 8.1 Take a server out. A visitor is on web2 for 20 s, and the drain comes a few seconds after the start (run.fresh).
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { cutOff, film, large, tell, SERVERS_NOW } from './shared.mjs';

const one = film(20, 'web2 once'), many = film(10, 'web3');
let took = 0;

mountLesson({
  right: 'B',
  example: {
    scene: {...one, files: {...one.files, 'lb:/etc/haproxy/haproxy.cfg': shop()}},
    hosts: ['lb', 'web2', 'visitor'],
    chips: [SERVERS_NOW, tell('set server servers/web2 state ready'), tell('set server servers/web2 state drain'), 'curl -s http://shop.example/'],
    run: {
      on: 'lb', command: tell('set server servers/web2 state drain'), note: 'web2 is drained now.', fresh: true,
      before: list => list.length >= 5,
      until(list, seconds) {
        const at = list.findIndex(large);
        if (at >= 0 && at === list.length - 1) took = seconds;
        return at >= 0 && list.length - at > 3;
      },
      after({list}) {
        const at = list.findIndex(large), others = list.filter(v => !large(v));
        if (at < 0 || cutOff(list[at]) || list[at].server !== 'web2') return {odd: 'This run was unusual: nobody was loading the large file from web2. Choose Run to see it again.'};
        // While the command runs, up to a second or two, web2 may still get a visitor or two.
        const late = others.slice(8).filter(v => v.server === 'web2').length;
        return {text: `In your run, the visitor stayed on web2 for ${Math.round(took)} more seconds and got the whole file. Meanwhile web1 and web3 answered ${list.slice(0, at).filter(v => v.server !== 'web2').length} others.`,
          odd: late ? 'This run was unusual: web2 got new visitors. Choose Run to see it again.' : ''};
      },
    },
  },
  fix: {
    scene: {...many, files: {...many.files, 'lb:/etc/haproxy/haproxy.cfg': shop()}},
    hosts: ['lb', 'web3', 'visitor'],
    chips: [SERVERS_NOW, 'nginx -s stop'],
    async check({on, stat, visitors, wrong}) {
      const state = await stat('servers'), here = await stat('servers', {field: 'scur'}), failed = await stat('servers', {field: 'econ'}), again = await stat('servers', {field: 'wretr'});
      if (!state.web3) return '<p>The balancer no longer answers, or web3 is not in its list. Choose <strong>Reset</strong>, and leave the balancer running.</p>';
      if ((await on('visitor', 'grep -c ^cut /tmp/film.log')).text.trim() > 0) return '<p>A visitor was cut off in the middle of the large file. Choose <strong>Reset</strong>. This time, look how many visitors web3 has before you stop it.</p>';
      if ((await on('web3', 'pgrep nginx')).text.trim()) {
        if (!/DRAIN|MAINT/.test(state.web3) && (await stat('servers', {field: 'weight'})).web3 !== '0') return wrong ? '<p>web3 still gets new visitors. Which command in step 3 lets a server run empty? Here the server is another one.</p>'
          : '<p>web3 still gets new visitors. Tell the balancer first to send it no more.</p>';
        return +here.web3 ? `<p>web3 gets no new visitors now, but somebody is still loading a file from it. Wait until the balancer shows 0 for web3.</p>`
          : '<p>web3 is empty now, but its web server still runs. Stop it on web3.</p>';
      }
      if (+failed.web3 || +again.web3) return '<p>web3 was stopped while it still got new visitors, so somebody waited for a server that was not there. Choose <strong>Reset</strong>, and tell the balancer first.</p>';
      return (await visitors(5, 30000)).slice(1).some(v => v.code !== '200') ? '<p>Some visitors still get an error. Choose <strong>Reset</strong>, and tell the balancer before you stop web3.</p>' : null;
    },
    answer: `<p>First drain web3, on lb:</p><pre class="code-block">${tell('set server servers/web3 state drain')}</pre><p>Then look until web3 has 0 visitors:</p><pre class="code-block">${SERVERS_NOW}</pre><p>Then stop the web server, on web3:</p><pre class="code-block">nginx -s stop</pre>`,
    word: 'Done.',
    notYet: 'Not done yet.',
    passed: 'web3 ran empty before it stopped, so nobody lost a page or a file. It can be repaired now.',
  },
});
