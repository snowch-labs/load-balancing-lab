// The task of chapter 1: three pages on three servers, each with another reason why it does not come. web1's stock program uses
// another port, web2's web server is stopped, and web3 has the page at another path.
import { mountTask } from '../../lesson.mjs';
import { ROUTE, again, VISITOR, site, asked } from './shared.mjs';

const LIST = 'Our pages: /hats /shoes /price-list';

mountTask({
  fix: {
    scene: {
      files: {
        'web1:/etc/lab/stock.conf': site({port: 8000, name: 'stock', pages: {'/': 'In stock: 9 hats, 4 pairs of shoes', '/stock': 'In stock: 9 hats, 4 pairs of shoes'}}),
        'web2:/etc/nginx/nginx.conf': site({pages: {'/': 'The shop', '/orders': 'Orders today: 5 hats'}}),
        'web3:/etc/nginx/nginx.conf': site({pages: {'/': LIST, '/hats': 'Hats: straw, wool, felt', '/shoes': 'Shoes: red, brown, black', '/price-list': 'A hat costs 20, a pair of shoes 60'}, other: [404, LIST]}),
      },
      setup: [ROUTE, ['web1', 'nginx -s stop'], ['web1', 'nginx -c /etc/lab/stock.conf'], ['web2', 'nginx -s stop'], again('web3')],
      balancer: false, visitors: false,
      ready: ['web3', 'curl -s http://127.0.0.1/ | grep -q Our'],
    },
    hosts: ['visitor', 'web1', 'web2', 'web3'],
    chips: ['curl -v http://10.0.2.11/stock', 'curl -v http://10.0.2.12/orders', 'curl -v http://10.0.2.13/prices', 'ss -ltn'],
    async check({on}) {
      const got = async (host, path, name) => (await asked(on, host, name)).some(one => one.from === VISITOR && one.status === '200' && one.path === path);
      const missing = [];
      if (!(await got('web1', '/stock', 'stock'))) missing.push('<li><strong>The stock (web1).</strong> A refusal can mean that the port is wrong. Which port does web1 listen on? See <a href="../1-1/">lesson 1.1</a>.</li>');
      if (!(await got('web2', '/orders'))) missing.push((await on('web2', 'ss -ltn')).text.includes(':80 ')
        ? '<li><strong>The orders (web2).</strong> The web server runs now. Ask for the page once more, on visitor.</li>'
        : '<li><strong>The orders (web2).</strong> Does any program listen on web2? See <a href="../1-3/">lesson 1.3</a>.</li>');
      if (!(await got('web3', '/price-list'))) missing.push('<li><strong>The prices (web3).</strong> web3 answers. Read the status, and the text that comes with it. See <a href="../1-2/">lesson 1.2</a>.</li>');
      return missing.length ? `<p>The visitor has ${['two', 'one', 'none'][missing.length - 1]} of the three pages so far. Still to do:</p><ul>${missing.join('')}</ul>` : null;
    },
    answer: `<p>On web2, start the web server:</p><pre class="code-block">nginx</pre><p>Then on visitor, one after another:</p><pre class="code-block">curl http://10.0.2.11:8000/stock
curl http://10.0.2.12/orders
curl http://10.0.2.13/price-list</pre>`,
    word: 'All three pages are there.', notYet: 'Not there yet.',
    passed: 'On web1 the port was wrong, on web2 the web server was stopped, and on web3 the path was wrong.',
  },
  question: {
    accept: /^\(?52\)?\.?$/,
    replies: [
      [/^\(?7\)?$/, 'The number 7 means that <code>curl</code> could not connect at all. Here the connection worked. Look further down the list.'],
      [/^\(?28\)?$/, 'The number 28 means that the time ran out. Here the server ended the connection by itself. Look further down the list.'],
      [/^\(?56\)?$/, 'The number 56 means that something went wrong while data came in. Here nothing came at all. Look a few lines further up.'],
    ],
    other: 'That is not the number. Search the manual for "EXIT CODES", and read the list for a server that did not reply.',
    answer: 'It is 52: "The server did not reply anything, which here is considered an error."',
    right: '<strong>Right.</strong> The number is 52. The manual says: "The server did not reply anything, which here is considered an error."',
  },
});
