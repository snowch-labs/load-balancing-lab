// 4.1 TCP mode. The run is one curl with three addresses on one kept connection. No row of visitors: each of those opens a
// connection of its own, and would take turns between the runs.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { servingPages, serverOf, store, storePart, storeAnswers, pagesOf, NO_PAGES } from './shared.mjs';

const pages = servingPages(), three = 'curl -s shop.example/shoes shop.example/hats shop.example/bags', ping = 'redis-cli -h shop.example ping';

mountLesson({
  right: 'B',
  example: {
    scene: {...pages, files: {...pages.files, 'lb:/etc/haproxy/haproxy.cfg': shop().replace('mode http', 'mode tcp')}, visitors: false},
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: [three, 'curl -s shop.example/shoes', 'cat /etc/haproxy/haproxy.cfg'],
    run: {
      on: 'visitor', command: three,
      shows: /^\/shoes from (web\d)\s+\/hats from \1\s+\/bags from \1\s*$/,
      after: ({text}) => ({text: serverOf(text) ? `In your run, ${serverOf(text)} answered all three.` : ''}),
    },
  },
  fix: {
    scene: {...pages, files: {...pages.files, 'lb:/etc/haproxy/haproxy.cfg': shop() + storePart}, setup: [...pages.setup, store], visitors: false},
    hosts: ['visitor', 'lb', 'inside'],
    chips: [ping, three],
    file: {},
    async check(tools) {
      const lines = await pagesOf(tools, ['/shoes', '/hats', '/bags'], list => list.length === 3);
      if (lines.length < 3) return NO_PAGES;
      if (await storeAnswers(tools)) return null;
      const text = tools.text.replace(/#.*/g, ''), part = name => new RegExp(`^${name} store\\b[^\\n]*\\n((?:[ \\t]+[^\\n]*\\n?|\\n)*)`, 'm').exec(text)?.[1];
      if (part('frontend') == null || part('backend') == null) return '<p>The store has lost a part of the file. It needs its <code>frontend</code> and its <code>backend</code>. Choose <strong>Undo all changes</strong>, and try again.</p>';
      if (/mode\s+tcp/.test(part('frontend')) && !/mode\s+tcp/.test(part('backend'))) return '<p>The store\'s frontend passes on bytes now, but its backend still expects HTTP. Which mode does the backend have, and where does it get it from?</p>';
      return tools.wrong ? '<p>The store still does not answer. In which mode do the two parts called <code>store</code> work? Look at the lines under <code>defaults</code> too.</p>'
        : '<p>The store still does not answer. The balancer takes what the visitor sends for an HTTP request. How do you tell it not to read the bytes?</p>';
    },
    answer: '<p>The store does not speak HTTP, so its frontend and its backend both need TCP mode:</p><pre class="code-block">frontend store\n  mode tcp\n  bind :6379\n  default_backend store\n\nbackend store\n  mode tcp\n  server inside 10.0.2.50:6379 check</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The balancer passes on the store\'s bytes without reading them, so Redis and its visitor understand each other. The shop\'s pages still come.',
  },
});
