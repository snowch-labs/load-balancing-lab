// 4.2 HTTP mode: the same kind of run as 4.1, so that only the balancer's mode differs. The page shows a header that the
// balancer adds, and "?" when it is missing.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { servingPages, serverOf, pagesOf, NO_PAGES } from './shared.mjs';

const pages = servingPages({page: '$uri in $money from $hostname\\n', http: '  map $http_currency $money { "" "?"; default $http_currency; }\n'});
const three = 'curl -s shop.example/shoes shop.example/hats shop.example/bags', header = 'http-request set-header Currency EUR';
const count = `curl -s -w 'new connections: %{num_connects}\\n' shop.example/shoes shop.example/hats`;

mountLesson({
  right: 'B',
  example: {
    scene: {...pages, files: {...pages.files, 'lb:/etc/haproxy/haproxy.cfg': shop({}, {backend: [header]})}, visitors: false},
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: [count, three, 'curl -s 10.0.2.11/shoes', 'cat /etc/haproxy/haproxy.cfg'],
    run: {
      on: 'visitor', command: three,
      shows: /^\/shoes in EUR from (web\d)\s+\/hats in EUR from (?!\1)(web\d)\s+\/bags in EUR from (?!\1|\2)web\d\s*$/,
      after({text}) {
        const names = text.trim().split('\n').map(serverOf);
        return {text: names.length === 3 && names.every(Boolean) ? `In your run, the pages came from ${names[0]}, ${names[1]} and ${names[2]}.` : ''};
      },
    },
  },
  fix: {
    scene: {...pages, files: {...pages.files, 'lb:/etc/haproxy/haproxy.cfg': shop({}, {frontend: ['mode tcp'], backend: ['mode tcp', header.replace('EUR', 'GBP')]})}, visitors: false},
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: [three],
    file: {},
    async check(tools) {
      const lines = await pagesOf(tools, ['/shoes', '/hats', '/bags'], list => list.length === 3 && list.every(line => line.includes(' in GBP ')));
      if (lines.length < 3) return NO_PAGES;
      const shared = new Set(lines.map(serverOf)).size, priced = lines.every(line => line.includes(' in GBP '));
      if (priced && shared === 3) return null;
      if (priced) return `<p>The pages have their currency, but not all three servers answered. All three belong in the backend <code>servers</code>, in turn.</p>`;
      if (shared > 1) return '<p>The balancer reads each request now, but the servers are not told that the currency is GBP. Is the line that sets it still in the file, as it was?</p>';
      return tools.wrong ? '<p>One server still answers all three requests, and the currency is missing. Both have the same cause. In which mode does each part of the file work?</p>'
        : '<p>The pages still come without a currency. Choose <strong>Test the file</strong>: what does the balancer say about the line that sets it?</p>';
    },
    answer: '<p>The frontend and the backend both have a line of their own that sets TCP mode. So the balancer does not read the requests, and cannot add a header to them. In both places the line should be:</p><pre class="code-block">  mode http</pre><p>You can also delete both lines, because <code>defaults</code> already sets this mode. Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The balancer reads each request now. It adds the currency to every one, and shares them between the three servers.',
  },
});
