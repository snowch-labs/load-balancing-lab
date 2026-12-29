// The task of chapter 8: a server out and a share for a new version, in the file, so that a reload keeps both. The check reloads.
import { mountTask } from '../../lesson.mjs';
import { shop, web } from '../../configs.mjs';
import { tell, SERVERS_NOW } from './shared.mjs';

const RELOAD = 'haproxy -D -f /etc/haproxy/haproxy.cfg -p /run/haproxy.pid -sf $(cat /run/haproxy.pid)';
const weights = 'echo "show stat" | socat stdio /run/haproxy.sock | grep ,web | cut -d, -f2,19';
const out = (state, weight, name) => weight[name] === '0' || /DRAIN|MAINT/.test(state[name] ?? '');

mountTask({
  fix: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': shop(), 'web3:/etc/nginx/nginx.conf': web({page: 'the new shop, from $hostname\\n'})},
      setup: [['web3', 'nginx -s reload']], visitors: {gap: 0.1}},
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: [weights, SERVERS_NOW, 'curl -s http://shop.example/'],
    file: {},
    async check({on, stat, visitors, pause}) {
      const was = [await stat('servers'), await stat('servers', {field: 'weight'})];
      if (!was[0].web1) return '<p>The balancer does not run with these servers. Choose <strong>Test the file</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
      if ((await on('lb', RELOAD)).code) return '<p>The balancer could not be reloaded. Choose <strong>Test the file</strong> and read what it says.</p>';
      await pause(500);
      const state = await stat('servers');
      if (!state.web1 || !state.web2 || !state.web3) return '<p>All three servers belong in the list, web2 too: tomorrow it is needed again. Put its line back, and keep new visitors away in another way.</p>';
      // The first three may have come before the reload.
      const list = (await visitors(23, 80000)).slice(3), count = name => list.filter(v => v.server === name).length;
      if (list.length < 20 || list.some(v => v.code !== '200')) return '<p>Some visitors got an error or waited long. All three web servers have to run. Choose <strong>Reset</strong> if one was stopped.</p>';
      if (count('web2')) return out(...was, 'web2') ? '<p>Before the reload web2 got nobody, and now it gets visitors again. A command changes only the balancer that runs. What lasts has to stand in the file.</p>'
        : `<p>${count('web2')} of 20 visitors went to web2, and none should. Which weight sends nobody to a server?</p>`;
      const n = count('web3');
      if (n >= 3 && n <= 5) return null;
      return `<p>web2 gets nobody. But ${n} of 20 visitors went to web3, and one in five is 4 of 20. A server's share is its weight divided by all weights together. A server without <code>weight</code> in its line has the weight 1.</p>`;
    },
    answer: '<p>The share of web3 is its weight divided by all weights: 25 / (100 + 0 + 25) is one fifth. So the lines should be:</p><pre class="code-block">  server web1 10.0.2.11:80 check weight 100\n  server web2 10.0.2.12:80 check weight 0\n  server web3 10.0.2.13:80 check weight 25</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>. Other weights with the same shares, such as 4, 0 and 1, are right too.</p>',
    word: 'Done.',
    notYet: 'Not ready yet.',
    passed: 'web2 gets no new visitors, web3 gets one in five, and both stayed so after a reload.',
  },
  question: {
    accept: /^hard-stop-after( \d+(ms|s|m|h|d)?)?$/,
    replies: [
      [/^(grace)\b/, '<p>That setting makes HAProxy wait <em>before</em> it begins to end. Look for one that limits how long the ending may take.</p>'],
      [/^timeout/, '<p>A <code>timeout</code> is about one visitor who is silent, and not about the old HAProxy as a whole. Search for the word in bold.</p>'],
      [/soft-stop/, '<p>That is the manual\'s word for this way of ending. Which setting gives it a longest time? Look for the word in the descriptions of the settings.</p>'],
    ],
    other: '<p>Not that one. Search the manual for the word in bold, and read the first sentence of each setting that has it.</p>',
    answer: '<p>The setting is <code>hard-stop-after</code>. For example, this ends the old HAProxy after 30 seconds at the latest:</p><pre class="code-block">global\n  hard-stop-after 30s</pre>',
    right: '<strong>Right.</strong> With <code>hard-stop-after</code>, the old HAProxy ends after that time, even if a visitor is still there. That visitor is cut off, so choose the time with care.',
  },
});
