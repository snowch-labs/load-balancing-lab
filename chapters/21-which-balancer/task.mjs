// The task of chapter 21: a wrong port (21.1), a server that answers 500 (21.2), and error_page, which no lesson shows.
import { mountTask } from '../../lesson.mjs';
import { web } from '../../configs.mjs';
import { balancer, NGINX, LOG, DOWN, listed } from './shared.mjs';

const TEXT = 'We open again at nine.', WEBS = ['web1', 'web2', 'web3'];

mountTask({
  fix: {
    scene: {
      files: {[`lb:${NGINX}`]: balancer({ports: [80, 80, 8080], server: ['', 'location = /closed.txt {', '  root /srv;', '}']}).replace('    \n', '\n'),
        'lb:/srv/closed.txt': TEXT + '\n', [`web2:${NGINX}`]: web({status: 500, page: 'web2 has a fault\\n'})},
      setup: [['web2', 'nginx -s reload'], ['lb', 'nginx']], balancer: false,
    },
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: [LOG, 'curl -s http://shop.example/', 'curl -s http://shop.example/closed.txt', 'ss -ltn', 'nginx -s stop', 'nginx'],
    file: {path: NGINX, name: 'balancer'},
    word: 'The new balancer is ready.', notYet: 'Not ready yet.',
    async check({on, visitors, pause, text}) {
      const states = await Promise.all(WEBS.map(name => on('lb', `curl -s -o /dev/null -w "%{http_code}" http://10.0.2.1${name.slice(3)}/`)));
      if (states.map(state => state.text.trim()).join(' ') !== '200 500 200') return '<p>The three servers are not as they were at the start. Choose <strong>Reset</strong>, and change only the balancer\'s file.</p>';
      const list = (await visitors(9, 30000)).slice(1);
      if (!list.length || list.every(v => v.code === '000')) return DOWN;
      if (!listed(text).includes('web2')) return '<p>web2 is out of the list, and would get no visitors after its repair. Put its line back, and let nginx deal with the error.</p>';
      if (list.some(v => v.code === '500')) return '<p>Some visitors still get the error 500 from web2. nginx has to try the next server for that status too. <a href="../21-2/">Lesson 21.2</a> shows the setting.</p>';
      if (list.some(v => v.code !== '200')) return '<p>Some visitors still get an error. Choose <strong>Check</strong> once more.</p>';
      const silent = ['web1', 'web3'].filter(name => !list.some(v => v.server === name));
      if (silent.length) return `<p>Every visitor gets a page now, but none comes from ${silent.join(' or ')}, although it works. nginx hides this fault, because it takes another server each time. What do its messages on lb say about it?</p>`;
      let seen;
      try {
        await Promise.all(WEBS.map(name => on(name, 'nginx -s stop')));
        await pause(500);
        seen = (await on('visitor', 'for i in 1 2 3; do curl -s http://shop.example/; done')).text;
      } finally {
        await Promise.all(WEBS.map(name => on(name, 'nginx')));
        await on('lb', 'nginx -s reload');
      }
      if (seen.split(TEXT).length === 4) return null;
      if (/^\s*error_page\b/m.test(text)) return '<p>The visitors are safe while web2 has its fault. But when all three servers were off, they did not get the shop\'s text. Look at your new line again. It needs the number of the error that nginx has then, and the address of the text as the <code>location</code> in the file has it.</p>';
      return /502 Bad Gateway/.test(seen) ? '<p>The visitors are safe while web2 has its fault. But when all three servers were off, a visitor saw nginx\'s own page for the error 502. The manual of the core module has a setting that shows a page of your own for an error. Its examples show how to write the line.</p>'
        : '<p>When all three servers were off, visitors no longer saw nginx\'s page, but they did not get the shop\'s text either. The address of the text is the one in the <code>location</code> that is ready in the file.</p>';
    },
    answer: '<p>Three things change. web3 listens on port 80, so its line in the list is:</p><pre class="code-block">    server 10.0.2.13:80;</pre><p>These two lines go below <code>listen</code>. The second one is new, and shows the text when nginx has the error 502:</p><pre class="code-block">    proxy_next_upstream error timeout http_500;\n    error_page 502 /closed.txt;</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'Visitors get pages from web1 and web3, and read the shop\'s own text when every server is off. You found the setting for it in the manual.',
  },
  question: {
    accept: /^(60 ?(s|sec|secs|seconds)?|(1|one) ?(m|min|minute)|sixty( seconds)?|(proxy_connect_timeout )?60s?;?)$/,
    replies: [
      [/^75/, 'The manual names 75 seconds as a limit for this setting. Look at the line <strong>Default</strong> above that sentence.'],
      [/^10 ?(s|sec|seconds)?$/, 'Ten seconds is how long nginx leaves a server alone after a failure. The question is how long it waits for a connection. Look for a setting with "connect" and "timeout" in its name.'],
    ],
    other: 'Not that one. Look for the setting with "connect" and "timeout" in its name, and read its line <strong>Default</strong>.',
    answer: 'It is 60 seconds. The setting is <code>proxy_connect_timeout</code>.',
    right: 'Right. The setting is <code>proxy_connect_timeout</code>. A minute is long for a visitor, so many balancers have a line like this:<pre class="code-block">proxy_connect_timeout 2s;</pre>',
  },
});
