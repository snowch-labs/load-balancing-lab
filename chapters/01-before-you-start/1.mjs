// 1.1 An address and a port. Two web servers run on web1, each a program of its own with its own port.
import { mountLesson } from '../../lesson.mjs';
import { ROUTE, again, VISITOR, site, asked } from './shared.mjs';

mountLesson({
  right: 'B',
  example: {
    scene: {
      files: {'web1:/etc/nginx/nginx.conf': site({pages: {'/': 'The shop: hats and shoes'}}),
        'web1:/etc/lab/stock.conf': site({port: 8080, name: 'stock', pages: {'/': 'In stock: 12 hats, 7 pairs of shoes'}})},
      setup: [ROUTE, again('web1'), ['web1', 'nginx -c /etc/lab/stock.conf']],
      balancer: false, visitors: false,
      ready: ['visitor', 'curl -s http://10.0.2.11/ | grep -q shop && curl -s http://10.0.2.11:8080/ | grep -q stock'],
    },
    hosts: ['visitor', 'web1'],
    chips: ['curl http://10.0.2.11/', 'curl http://10.0.2.11:80/', 'curl http://10.0.2.11:8080/', 'ss -ltn', "ss -ltn | awk '{print $4}'"],
    run: {on: 'visitor', command: 'curl http://10.0.2.11:8080/', shows: /In stock/},
  },
  fix: {
    scene: {
      files: {'web2:/etc/nginx/nginx.conf': site({pages: {'/': 'The shop: hats and shoes'}}),
        'web2:/etc/lab/orders.conf': site({port: 9000, name: 'orders', pages: {'/': 'Orders today: 3 hats, 1 pair of shoes'}})},
      setup: [ROUTE, again('web2'), ['web2', 'nginx -c /etc/lab/orders.conf']],
      balancer: false, visitors: false,
      ready: ['web2', 'curl -s http://127.0.0.1/ | grep -q shop && ss -ltn | grep -q :9000'],
    },
    hosts: ['visitor', 'web2'],
    chips: ['curl http://10.0.2.12:8080/', 'ss -ltn'],
    async check({on, wrong}) {
      const orders = (await asked(on, 'web2', 'orders')).filter(one => one.status === '200');
      if (orders.some(one => one.from === VISITOR)) return null;
      if (orders.length) return '<p>That is the right port, but web2 asked itself. Choose <strong>visitor</strong> in the terminal, and ask from there.</p>';
      if ((await asked(on, 'web2')).some(one => one.from === VISITOR)) return '<p>Port 80 leads to the pages of the shop. Another program on web2 has the orders. Look for a second port in the output of <code>ss</code> on web2.</p>';
      return wrong ? '<p>On web2, run <code>ss</code> as the lesson shows. In each line, read the number after the colon in the column of the local address. Then use that number in the address, on visitor.</p>'
        : '<p>No request from visitor has reached the program with the orders. Which ports does web2 listen on? The lesson shows the command that lists them.</p>';
    },
    answer: '<p>On web2, this command lists the ports:</p><pre class="code-block">ss -ltn</pre><p>There are two: 80 and 9000. Port 80 has the pages of the shop, so the orders are at 9000. On visitor:</p><pre class="code-block">curl http://10.0.2.12:9000/</pre>',
    word: 'Found.', notYet: 'Not found yet.',
    passed: 'The orders were on web2 all the time, at port 9000. The address was right, and only the port was wrong.',
  },
});
