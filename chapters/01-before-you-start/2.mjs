// 1.2 Ask for a page. In the part to fix, the page of a wrong path looks friendly, so only the status tells that it is wrong.
import { mountLesson } from '../../lesson.mjs';
import { ROUTE, again, VISITOR, site, asked } from './shared.mjs';

const LIST = 'Welcome to the shop! Our pages: /hats /shoes /winter-sale';

mountLesson({
  right: 'B',
  example: {
    scene: {
      files: {'web1:/etc/nginx/nginx.conf': site({pages: {'/': 'The shop: hats and shoes', '/hats': 'Hats: straw, wool, felt'}})},
      setup: [ROUTE, again('web1')], balancer: false, visitors: false,
      ready: ['visitor', 'curl -s http://10.0.2.11/ | grep -q shop'],
    },
    hosts: ['visitor'],
    chips: ['curl -v http://10.0.2.11/offers', 'curl -v http://10.0.2.11/hats', 'curl http://10.0.2.11/offers'],
    run: {on: 'visitor', command: 'curl -v http://10.0.2.11/offers', shows: /< HTTP\/1\.1 404 Not Found/},
  },
  fix: {
    scene: {
      files: {'web2:/etc/nginx/nginx.conf': site({pages: {'/': LIST, '/hats': 'Hats: straw, wool, felt', '/shoes': 'Shoes: red, brown, black',
        '/winter-sale': 'Winter sale: all wool hats at half price'}, other: [404, LIST]})},
      setup: [ROUTE, again('web2')], balancer: false, visitors: false,
      ready: ['web2', 'curl -s http://127.0.0.1/ | grep -q Welcome'],
    },
    hosts: ['visitor'],
    chips: ['curl http://10.0.2.12/sale', 'curl -v http://10.0.2.12/sale'],
    async check({on}) {
      const mine = (await asked(on, 'web2')).filter(one => one.from === VISITOR);
      if (mine.some(one => one.status === '200' && one.path.split('?')[0] === '/winter-sale')) return null;
      if (!mine.length) return '<p>The visitor has not asked web2 for a page yet. Begin with the first command under the terminal.</p>';
      if (mine.some(one => one.status === '200')) return '<p>That page is there, but it is not the page of the sale. Read the list of pages that web2 sends.</p>';
      return '<p>Every answer had the status 404: web2 has no page at that path. Read the text that came with it. It names the pages that web2 has.</p>';
    },
    answer: '<p>The text from web2 lists its pages. The sale is at <code>/winter-sale</code>, so on visitor:</p><pre class="code-block">curl -v http://10.0.2.12/winter-sale</pre>',
    word: 'Found.', notYet: 'Not found yet.',
    passed: 'The visitor asked for the right path, and web2 answered with status 200 and the page of the sale.',
  },
});
