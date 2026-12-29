// 4.3 Rules by path. The run asks for three paths on one connection. In the fix, the visitors ask for the path whose rule
// never comes to its turn, so the row of visitors shows the fault, and the repair.
import { mountLesson } from '../../lesson.mjs';
import { servingPages, serverOf, shopWith, pagesOf, NO_PAGES } from './shared.mjs';

const pages = servingPages(), three = 'curl -s shop.example/photos/red.jpg shop.example/shoes shop.example/shoes/photos/red.jpg';
const all = 'curl -s shop.example/hats shop.example/shoes shop.example/shoes/photos/red.jpg';

mountLesson({
  right: 'A',
  example: {
    scene: {...pages, files: {...pages.files, 'lb:/etc/haproxy/haproxy.cfg': shopWith(['web1', 'web2'],
      {frontend: ['acl photos path_beg /photos', 'use_backend pictures if photos']}, '\nbackend pictures\n  server web3 10.0.2.13:80 check\n')}, visitors: false},
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: [three, 'curl -s shop.example/photos', 'curl -s shop.example/photoshop', 'curl -s shop.example/Photos', 'cat /etc/haproxy/haproxy.cfg'],
    run: {
      on: 'visitor', command: three,
      shows: /^\/photos\/red\.jpg from web3\s+\/shoes from web[12]\s+\/shoes\/photos\/red\.jpg from web[12]\s*$/,
    },
  },
  fix: {
    scene: {...pages, files: {...pages.files, 'lb:/etc/haproxy/haproxy.cfg': shopWith(['web1'],
      {frontend: ['acl shoes path_beg /shoes', 'acl shoe_photos path_beg /shoes/photos', 'use_backend shoes if shoes', 'use_backend photos if shoe_photos']},
      '\nbackend shoes\n  server web2 10.0.2.12:80 check\n\nbackend photos\n  server web3 10.0.2.13:80 check\n')}, visitors: {path: '/shoes/photos/red.jpg'}},
    hosts: ['visitor', 'lb'],
    chips: [all],
    file: {},
    async check(tools) {
      const right = list => serverOf(list[0]) === 'web1' && serverOf(list[1]) === 'web2' && serverOf(list[2]) === 'web3';
      const lines = await pagesOf(tools, ['/hats', '/shoes', '/shoes/photos/red.jpg'], right);
      if (lines.length < 3) return NO_PAGES;
      if (right(lines)) return null;
      const [hats, shoes, photo] = lines.map(serverOf);
      if (hats !== 'web1') return `<p>The page of hats comes from ${hats}. No rule is about hats, so it should come from web1, the server of the default backend.</p>`;
      if (photo !== 'web3') {
        if (photo === 'web1') return '<p>The photo now comes from web1, the server for everything that fits no rule. Both rules should stay in the file. Look at what each test compares.</p>';
        return tools.wrong ? '<p>The photo still comes from web2. Changing the order of the <code>acl</code> lines does nothing, because they only give names to tests. Which lines choose a backend, and which of them comes first?</p>'
          : '<p>The photo still comes from web2. Its path passes both tests. Which of the two rules does the balancer come to first?</p>';
      }
      return `<p>The photo comes from web3 now, but the page of shoes comes from ${shoes}. It should come from web2.</p>`;
    },
    answer: '<p>The path of the photo begins with /shoes too, so the first rule took it. The rule for fewer paths has to stand first:</p><pre class="code-block">  use_backend photos if shoe_photos\n  use_backend shoes if shoes</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The rule for the photos of shoes now has its turn before the wider rule for all of /shoes. Photos come from web3, the other pages of shoes from web2, and all else from web1.',
  },
});
