// The task joins the chapter: a store that needs TCP mode, a shop that needs HTTP mode, and two rules in the wrong order.
// The second fault shows only after the first is mended, because in TCP mode no rule about a path is ever true.
import { mountTask } from '../../lesson.mjs';
import { servingPages, serverOf, shopWith, store, storePart, storeAnswers, pagesOf, NO_PAGES } from './shared.mjs';

const pages = servingPages();

mountTask({
  fix: {
    scene: {...pages, setup: [...pages.setup, store], visitors: false, files: {...pages.files, 'lb:/etc/haproxy/haproxy.cfg': shopWith(['web1'],
      {frontend: ['acl account path_beg /account', 'acl bills path_beg /account/bills', 'use_backend account if account', 'use_backend bills if bills']},
      '\nbackend account\n  server web2 10.0.2.12:80 check\n\nbackend bills\n  server web3 10.0.2.13:80 check\n' + storePart).replace('mode http', 'mode tcp')}},
    hosts: ['visitor', 'lb'],
    chips: ['curl -s shop.example/shoes shop.example/account shop.example/account/bills/7', 'redis-cli -h shop.example ping'],
    file: {},
    async check(tools) {
      const right = list => serverOf(list[0]) === 'web1' && serverOf(list[1]) === 'web2' && serverOf(list[2]) === 'web3';
      const lines = await pagesOf(tools, ['/shoes', '/account', '/account/bills/7'], right);
      if (lines.length < 3) return NO_PAGES;
      const [shoes, account, bill] = lines.map(serverOf), stored = await storeAnswers(tools);
      const lost = '<p>The store does not answer <code>PONG</code> any more. It does not speak HTTP, so the balancer must not read its bytes. Both parts called <code>store</code> need that.</p>';
      if (right(lines)) return stored ? null : lost;
      if (shoes === 'web1' && account === 'web1' && bill === 'web1') return tools.wrong ? '<p>All three pages still come from web1, so no rule was true. Rules about a path need a balancer that reads the request. Does it?</p>'
        : '<p>All three pages came from web1, on one connection. The rules for /account did nothing. What does the balancer need to do before it can know a path?</p>';
      if (!stored) return lost;
      if (shoes === 'web1' && account === 'web2' && bill === 'web2') return '<p>The rules work now, but the bill comes from web2, not from web3. Its path passes two tests. Which rule comes first?</p>';
      return `<p>Not every page comes from its own server yet. /shoes came from ${shoes}, /account from ${account}, and the bill from ${bill}. They should come from web1, web2 and web3.</p>`;
    },
    answer: '<p>There are two faults. The shop needs HTTP mode, and the store needs TCP mode. So write HTTP mode under <code>defaults</code>:</p><pre class="code-block">  mode http</pre><p>Then give both parts called <code>store</code> a line of their own:</p><pre class="code-block">  mode tcp</pre><p>The rule for the bills has to stand before the wider one:</p><pre class="code-block">  use_backend bills if bills\n  use_backend account if account</pre><p>Choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The balancer reads the shop\'s requests and sends each path to its own server. It passes on the store\'s bytes without reading them.',
  },
  question: {
    accept: /^(path_dir( photos)?|path -m dir( photos)?)$/,
    replies: [
      [/^path_sub/, 'This one finds the letters anywhere in the path. So it is also true for /photoshop.'],
      [/^path_end/, 'This one looks only at the end of the path. The path /shoes/photos/red.jpg ends with something else.'],
      [/^path_beg/, 'This one looks only at the beginning of the path. The folder can be further on.'],
      [/^path_reg/, 'A pattern of this kind could do it, but there is a test made for the name of a folder. Look at the others beside it.'],
      [/^path_dom/, 'This one also takes a dot as the end of a name, so it is true for /photos.html too. It is made for names of sites.'],
      [/^path_/, 'That is not the one. Compare what the manual says about each word that begins with <code>path_</code>.'],
      [/^(url_dir|base_dir|hdr_dir)/, 'Close, but this one looks at more than the path, or at something else. Find the one for the path.'],
      [/dir/, 'You found the kind of match. Now write the word that takes the place of <code>path_beg</code>.'],
    ],
    other: 'Not yet. Search the manual for <code>path_beg</code>. It stands in a short list of similar words. Then search for the names that the list gives to each kind of match.',
    answer: '<p>The word is <code>path_dir</code>. The manual calls it a "subdir match": it compares the whole parts between the slashes.</p>',
    right: '<strong>Right.</strong> The manual calls it a "subdir match". It compares whole parts between the slashes, so /photoshop does not pass.',
  },
});
